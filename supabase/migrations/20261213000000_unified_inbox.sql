-- AiSalesman: unified inbox
-- One inbox per shop for Messenger, Instagram messages, Facebook and Instagram comments,
-- and website chat. Every table carries shop_id and is protected by row-level security,
-- so a signed-in user can only ever read the shops they belong to.
--
-- Who writes what:
--   * Staff (role "authenticated") only READ, plus a few column updates on conversations.
--   * The server (service role) writes everything else through the functions at the bottom.

-- ---------------------------------------------------------------- types
create type public.channel_kind as enum ('messenger', 'instagram', 'webchat');
create type public.conversation_kind as enum ('message', 'comment');
create type public.message_direction as enum ('in', 'out');
create type public.sender_kind as enum ('customer', 'staff', 'ai', 'system');

-- ---------------------------------------------------------------- tables
create table public.shops (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(name) between 1 and 120),
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

create table public.shop_members (
  shop_id uuid not null references public.shops (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  role text not null default 'agent' check (role in ('owner', 'manager', 'agent')),
  display_name text,
  created_at timestamptz not null default now(),
  primary key (shop_id, user_id)
);
create index shop_members_user_idx on public.shop_members (user_id);

-- A connected Facebook Page, Instagram account or website chat widget.
--   messenger: external_id = Facebook Page id
--   instagram: external_id = Instagram professional account id, meta.page_id = linked Page id
--   webchat:   external_id = public widget key
create table public.channels (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  kind public.channel_kind not null,
  external_id text not null,
  name text,
  status text not null default 'active' check (status in ('active', 'needs_reconnect', 'disabled')),
  status_detail text,
  meta jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now(),
  unique (kind, external_id)
);
create index channels_shop_idx on public.channels (shop_id);

-- Page access tokens. Kept apart from channels so no browser query can ever select them:
-- row-level security is on and there is no policy, so only the service role can read.
create table public.channel_secrets (
  channel_id uuid primary key references public.channels (id) on delete cascade,
  access_token text not null,
  updated_at timestamptz not null default now()
);

create table public.contacts (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  external_id text not null,
  name text,
  username text,
  avatar_url text,
  created_at timestamptz not null default now(),
  unique (channel_id, external_id)
);
create index contacts_shop_idx on public.contacts (shop_id);

-- One row per thread in the inbox.
--   kind = message: one thread per customer per channel (thread_key = customer id)
--   kind = comment: one thread per customer per post (thread_key = post id + ':' + customer id)
create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  contact_id uuid not null references public.contacts (id) on delete cascade,
  kind public.conversation_kind not null,
  thread_key text not null,
  title text,
  post_url text,
  status text not null default 'open' check (status in ('open', 'closed')),
  assigned_to uuid references auth.users (id) on delete set null,
  unread_count integer not null default 0 check (unread_count >= 0),
  last_message_at timestamptz,
  last_message_preview text,
  last_customer_message_at timestamptz,
  created_at timestamptz not null default now(),
  unique (channel_id, kind, thread_key)
);
create index conversations_inbox_idx on public.conversations (shop_id, status, last_message_at desc);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  direction public.message_direction not null,
  sender public.sender_kind not null,
  sent_by uuid references auth.users (id) on delete set null,
  body text,
  attachments jsonb not null default '[]'::jsonb,
  -- Meta message id or comment id. Makes webhook deliveries safe to receive twice.
  external_id text,
  -- For replies in comment threads: 'public' (reply under the comment) or 'private' (direct message).
  reply_mode text check (reply_mode in ('public', 'private')),
  status text not null default 'sent' check (status in ('sent', 'failed')),
  error text,
  deleted_at timestamptz,
  created_at timestamptz not null default now(),
  unique (channel_id, external_id)
);
create index messages_thread_idx on public.messages (conversation_id, created_at);

-- Raw webhook deliveries that could not be filed, kept for debugging.
create table public.webhook_failures (
  id bigint generated always as identity primary key,
  source text not null,
  reason text not null,
  payload jsonb not null,
  received_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- row-level security
create or replace function public.is_shop_member(p_shop uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.shop_members m
    where m.shop_id = p_shop and m.user_id = (select auth.uid())
  );
$$;

alter table public.shops enable row level security;
alter table public.shop_members enable row level security;
alter table public.channels enable row level security;
alter table public.channel_secrets enable row level security;
alter table public.contacts enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.webhook_failures enable row level security;

create policy "members read their shop" on public.shops
  for select to authenticated using (public.is_shop_member(id));
create policy "members read their team" on public.shop_members
  for select to authenticated using (public.is_shop_member(shop_id));
create policy "members read channels" on public.channels
  for select to authenticated using (public.is_shop_member(shop_id));
create policy "members read contacts" on public.contacts
  for select to authenticated using (public.is_shop_member(shop_id));
create policy "members read conversations" on public.conversations
  for select to authenticated using (public.is_shop_member(shop_id));
create policy "members update conversations" on public.conversations
  for update to authenticated
  using (public.is_shop_member(shop_id)) with check (public.is_shop_member(shop_id));
create policy "members read messages" on public.messages
  for select to authenticated using (public.is_shop_member(shop_id));
-- channel_secrets and webhook_failures: no policies on purpose (service role only).

-- Explicit grants, so access does not depend on project defaults.
revoke all on public.shops, public.shop_members, public.channels, public.channel_secrets,
  public.contacts, public.conversations, public.messages, public.webhook_failures
  from anon, authenticated;
grant select on public.shops, public.shop_members, public.channels, public.contacts,
  public.conversations, public.messages to authenticated;
-- Staff may only change these three columns of a conversation.
grant update (status, assigned_to, unread_count) on public.conversations to authenticated;
grant all on public.shops, public.shop_members, public.channels, public.channel_secrets,
  public.contacts, public.conversations, public.messages, public.webhook_failures
  to service_role;

-- ---------------------------------------------------------------- functions for signed-in users

-- Creates a shop, makes the caller its owner, and gives it a website chat channel.
create or replace function public.create_shop(p_name text)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_user uuid := (select auth.uid());
  v_shop uuid;
begin
  if v_user is null then
    raise exception 'Sign in first';
  end if;
  if exists (select 1 from public.shop_members where user_id = v_user) then
    raise exception 'This account already belongs to a shop';
  end if;

  insert into public.shops (name, created_by) values (btrim(p_name), v_user) returning id into v_shop;
  insert into public.shop_members (shop_id, user_id, role) values (v_shop, v_user, 'owner');
  insert into public.channels (shop_id, kind, external_id, name)
    values (v_shop, 'webchat', 'wk_' || replace(gen_random_uuid()::text, '-', ''), 'Website chat');
  return v_shop;
end;
$$;
revoke all on function public.create_shop(text) from public, anon;
grant execute on function public.create_shop(text) to authenticated;

-- ---------------------------------------------------------------- functions for the server

-- Connects a Facebook Page or Instagram account to a shop and stores its token.
-- Refuses when the page is already connected to a different shop.
create or replace function public.connect_channel(
  p_shop uuid, p_kind public.channel_kind, p_external_id text, p_name text, p_meta jsonb, p_token text
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_channel public.channels;
begin
  select * into v_channel from public.channels where kind = p_kind and external_id = p_external_id;
  if found and v_channel.shop_id <> p_shop then
    return jsonb_build_object('ok', false, 'reason', 'connected_to_another_shop');
  end if;

  insert into public.channels (shop_id, kind, external_id, name, meta, status, status_detail)
    values (p_shop, p_kind, p_external_id, p_name, coalesce(p_meta, '{}'::jsonb), 'active', null)
  on conflict (kind, external_id) do update
    set name = excluded.name, meta = excluded.meta, status = 'active', status_detail = null
  returning * into v_channel;

  insert into public.channel_secrets (channel_id, access_token) values (v_channel.id, p_token)
  on conflict (channel_id) do update set access_token = excluded.access_token, updated_at = now();

  return jsonb_build_object('ok', true, 'channel_id', v_channel.id);
end;
$$;

-- Files one incoming (or echoed outgoing) message or comment into the inbox.
-- Safe to call twice with the same message: the second call changes nothing.
--
-- p = {
--   channel_kind, channel_external_id,
--   kind: 'message' | 'comment',
--   thread_key,                  -- omit for a page-side comment; then parent_external_id finds the thread
--   parent_external_id,
--   title, post_url,
--   contact: { external_id, name, username, avatar_url },
--   message: { external_id, direction, sender, body, attachments, reply_mode, created_at }
-- }
create or replace function public.ingest_message(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_channel public.channels;
  v_contact_id uuid;
  v_conv public.conversations;
  v_msg_id uuid;
  v_direction public.message_direction := coalesce(p #>> '{message,direction}', 'in')::public.message_direction;
  v_sender public.sender_kind := coalesce(p #>> '{message,sender}', 'customer')::public.sender_kind;
  v_kind public.conversation_kind := coalesce(p ->> 'kind', 'message')::public.conversation_kind;
  v_body text := p #>> '{message,body}';
  v_created timestamptz := coalesce((p #>> '{message,created_at}')::timestamptz, now());
  v_preview text;
begin
  select * into v_channel from public.channels
    where kind = (p ->> 'channel_kind')::public.channel_kind and external_id = p ->> 'channel_external_id';
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'unknown_channel');
  end if;

  if p ->> 'thread_key' is null then
    -- A reply written by the page itself (for example from Meta Business Suite):
    -- attach it to the thread of the comment it answers.
    select c.* into v_conv
      from public.messages m join public.conversations c on c.id = m.conversation_id
      where m.channel_id = v_channel.id and m.external_id = p ->> 'parent_external_id';
    if not found then
      return jsonb_build_object('ok', false, 'reason', 'unknown_thread');
    end if;
  else
    insert into public.contacts (shop_id, channel_id, external_id, name, username, avatar_url)
      values (v_channel.shop_id, v_channel.id, p #>> '{contact,external_id}',
              p #>> '{contact,name}', p #>> '{contact,username}', p #>> '{contact,avatar_url}')
    on conflict (channel_id, external_id) do update
      set name = coalesce(excluded.name, public.contacts.name),
          username = coalesce(excluded.username, public.contacts.username),
          avatar_url = coalesce(excluded.avatar_url, public.contacts.avatar_url)
    returning id into v_contact_id;

    insert into public.conversations (shop_id, channel_id, contact_id, kind, thread_key, title, post_url)
      values (v_channel.shop_id, v_channel.id, v_contact_id, v_kind, p ->> 'thread_key',
              p ->> 'title', p ->> 'post_url')
    on conflict (channel_id, kind, thread_key) do update
      set title = coalesce(excluded.title, public.conversations.title),
          post_url = coalesce(excluded.post_url, public.conversations.post_url)
    returning * into v_conv;
  end if;

  insert into public.messages (shop_id, channel_id, conversation_id, direction, sender, body,
                               attachments, external_id, reply_mode, created_at)
    values (v_channel.shop_id, v_channel.id, v_conv.id, v_direction, v_sender, v_body,
            coalesce(p #> '{message,attachments}', '[]'::jsonb), p #>> '{message,external_id}',
            p #>> '{message,reply_mode}', v_created)
  on conflict (channel_id, external_id) do nothing
  returning id into v_msg_id;

  if v_msg_id is null then
    return jsonb_build_object('ok', true, 'duplicate', true, 'shop_id', v_channel.shop_id,
                              'channel_id', v_channel.id, 'conversation_id', v_conv.id,
                              'contact_id', v_conv.contact_id);
  end if;

  v_preview := left(coalesce(nullif(btrim(v_body), ''), '[attachment]'), 140);
  update public.conversations set
    last_message_at = greatest(coalesce(last_message_at, v_created), v_created),
    last_message_preview = case when coalesce(last_message_at, v_created) <= v_created
                                then v_preview else last_message_preview end,
    last_customer_message_at = case when v_direction = 'in'
                                    then greatest(coalesce(last_customer_message_at, v_created), v_created)
                                    else last_customer_message_at end,
    unread_count = case when v_direction = 'in' then unread_count + 1 else unread_count end,
    status = case when v_direction = 'in' then 'open' else status end
  where id = v_conv.id;

  return jsonb_build_object('ok', true, 'duplicate', false, 'shop_id', v_channel.shop_id,
                            'channel_id', v_channel.id, 'conversation_id', v_conv.id,
                            'contact_id', v_conv.contact_id, 'message_id', v_msg_id);
end;
$$;

-- Records a reply sent from the inbox (or a failed attempt, so staff can see it failed).
create or replace function public.record_reply(
  p_conversation uuid, p_user uuid, p_body text, p_external_id text,
  p_reply_mode text, p_status text, p_error text
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.conversations;
  v_msg_id uuid;
begin
  select * into v_conv from public.conversations where id = p_conversation;
  if not found then
    raise exception 'Conversation not found';
  end if;

  insert into public.messages (shop_id, channel_id, conversation_id, direction, sender, sent_by,
                               body, external_id, reply_mode, status, error)
    values (v_conv.shop_id, v_conv.channel_id, v_conv.id, 'out', 'staff', p_user,
            p_body, p_external_id, p_reply_mode, coalesce(p_status, 'sent'), p_error)
  -- The webhook echo of this same reply may have arrived first: keep that row, add who sent it.
  on conflict (channel_id, external_id) do update set sent_by = excluded.sent_by
  returning id into v_msg_id;

  if coalesce(p_status, 'sent') = 'sent' then
    update public.conversations set
      last_message_at = now(),
      last_message_preview = left(p_body, 140),
      unread_count = 0
    where id = v_conv.id;
  end if;
  return v_msg_id;
end;
$$;

-- Marks a comment or message as edited or removed on the platform.
create or replace function public.amend_message(
  p_channel_kind public.channel_kind, p_channel_external_id text, p_external_id text,
  p_body text, p_deleted boolean
)
returns boolean
language plpgsql
security definer
set search_path = ''
as $$
begin
  update public.messages m set
    body = case when p_deleted then m.body else coalesce(p_body, m.body) end,
    deleted_at = case when p_deleted then now() else m.deleted_at end
  from public.channels c
  where c.id = m.channel_id and c.kind = p_channel_kind and c.external_id = p_channel_external_id
    and m.external_id = p_external_id;
  return found;
end;
$$;

revoke all on function public.connect_channel(uuid, public.channel_kind, text, text, jsonb, text) from public, anon, authenticated;
revoke all on function public.ingest_message(jsonb) from public, anon, authenticated;
revoke all on function public.record_reply(uuid, uuid, text, text, text, text, text) from public, anon, authenticated;
revoke all on function public.amend_message(public.channel_kind, text, text, text, boolean) from public, anon, authenticated;
grant execute on function public.connect_channel(uuid, public.channel_kind, text, text, jsonb, text) to service_role;
grant execute on function public.ingest_message(jsonb) to service_role;
grant execute on function public.record_reply(uuid, uuid, text, text, text, text, text) to service_role;
grant execute on function public.amend_message(public.channel_kind, text, text, text, boolean) to service_role;
grant execute on function public.is_shop_member(uuid) to authenticated, service_role;

-- ---------------------------------------------------------------- live updates
-- Lets the inbox screen hear about new messages without reloading (Supabase Realtime).
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.conversations;
    alter publication supabase_realtime add table public.messages;
  end if;
end;
$$;
