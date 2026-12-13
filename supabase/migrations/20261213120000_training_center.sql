-- AiSalesman: training center
-- 1. Imports a page's past Messenger and Instagram chats in the background.
-- 2. Pairs every customer question with how the shop answered it (qa_pairs).
-- 3. Holds the answers the AI drafts from those pairs, for staff to approve (learned_answers).
--
-- Same rules as the inbox: staff only read (plus one review function); the server writes.

-- ---------------------------------------------------------------- tables
-- True for threads that first came in through the history import. They start closed,
-- so thousands of old chats do not flood the Open tab of the inbox.
alter table public.conversations add column imported boolean not null default false;

-- One background run that reads a channel's past chats.
--   queued → scanning (listing chats) → reading (fetching messages) → organizing (sorting by topic) → done
create table public.import_jobs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  status text not null default 'queued'
    check (status in ('queued', 'scanning', 'reading', 'organizing', 'done', 'failed', 'cancelled')),
  since timestamptz not null,
  scan_cursor text,
  scan_pages integer not null default 0,
  total_threads integer not null default 0,
  done_threads integer not null default 0,
  failed_threads integer not null default 0,
  messages_imported integer not null default 0,
  error text,
  -- A worker holds the job until this time; another worker may take over afterwards.
  locked_until timestamptz,
  -- Set when Meta asks us to slow down.
  retry_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  finished_at timestamptz
);
create index import_jobs_shop_idx on public.import_jobs (shop_id, created_at desc);
-- At most one running import per channel.
create unique index import_jobs_one_active on public.import_jobs (channel_id)
  where status in ('queued', 'scanning', 'reading', 'organizing');

-- The chats one import still has to read. Service role only.
create table public.import_threads (
  job_id uuid not null references public.import_jobs (id) on delete cascade,
  external_id text not null,
  customer_external_id text,
  customer_name text,
  customer_username text,
  updated_time timestamptz,
  status text not null default 'pending' check (status in ('pending', 'done', 'failed')),
  error text,
  primary key (job_id, external_id)
);
create index import_threads_pending_idx on public.import_threads (job_id) where status = 'pending';

-- One customer question (one or more messages in a row) and the shop's answer to it, if any.
create table public.qa_pairs (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  channel_id uuid not null references public.channels (id) on delete cascade,
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  -- First message of the question. Keeps the pair stable when the thread is paired again.
  question_message_id uuid not null unique references public.messages (id) on delete cascade,
  kind public.conversation_kind not null,
  question text not null,
  answer text,
  answered_by text check (answered_by in ('staff', 'ai')),
  asked_at timestamptz not null,
  answered_at timestamptz,
  response_seconds integer,
  topic text,
  created_at timestamptz not null default now()
);
create index qa_pairs_topic_idx on public.qa_pairs (shop_id, topic, asked_at desc);
create index qa_pairs_conversation_idx on public.qa_pairs (conversation_id);
create index qa_pairs_untopiced_idx on public.qa_pairs (shop_id) where topic is null;

-- An answer the AI drafted from past chats. Only approved ones may be used to reply to customers.
create table public.learned_answers (
  id uuid primary key default gen_random_uuid(),
  shop_id uuid not null references public.shops (id) on delete cascade,
  topic text not null,
  question text not null,
  answer text not null,
  -- What the AI first wrote, kept so an edit can be compared with it.
  draft_answer text not null,
  note text,
  status text not null default 'draft' check (status in ('draft', 'approved', 'rejected')),
  evidence_count integer not null default 0,
  example_pair_ids uuid[] not null default '{}',
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  created_at timestamptz not null default now()
);
create index learned_answers_shop_idx on public.learned_answers (shop_id, status, topic);

-- ---------------------------------------------------------------- row-level security
alter table public.import_jobs enable row level security;
alter table public.import_threads enable row level security;
alter table public.qa_pairs enable row level security;
alter table public.learned_answers enable row level security;

create policy "members read imports" on public.import_jobs
  for select to authenticated using (public.is_shop_member(shop_id));
create policy "members read pairs" on public.qa_pairs
  for select to authenticated using (public.is_shop_member(shop_id));
create policy "members read learned answers" on public.learned_answers
  for select to authenticated using (public.is_shop_member(shop_id));
-- import_threads: no policy on purpose (service role only).

revoke all on public.import_jobs, public.import_threads, public.qa_pairs, public.learned_answers
  from anon, authenticated;
grant select on public.import_jobs, public.qa_pairs, public.learned_answers to authenticated;
grant all on public.import_jobs, public.import_threads, public.qa_pairs, public.learned_answers
  to service_role;

-- ---------------------------------------------------------------- pairing questions with answers

-- Rebuilds the question/answer pairs of one thread from its messages.
-- Messages in a row from the same side are joined: three customer messages followed by two
-- staff messages become one question with one answer. Topics already assigned are kept.
create or replace function public.rebuild_qa_pairs(p_conversation uuid)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_conv public.conversations;
  v_count integer;
begin
  select * into v_conv from public.conversations where id = p_conversation;
  if not found then
    return 0;
  end if;

  with ordered as (
    select m.id, m.direction, m.sender, m.body, m.created_at,
           lag(m.direction) over (order by m.created_at, m.id) as previous
    from public.messages m
    where m.conversation_id = p_conversation and m.status = 'sent' and m.deleted_at is null
      and m.sender in ('customer', 'staff', 'ai')
  ), marked as (
    select *, sum(case when direction is distinct from previous then 1 else 0 end)
                over (order by created_at, id) as run
    from ordered
  ), runs as (
    select run, direction,
           (array_agg(id order by created_at, id))[1] as first_id,
           min(created_at) as started_at,
           string_agg(nullif(btrim(body), ''), E'\n' order by created_at, id) as body,
           bool_or(sender = 'staff') as has_staff
    from marked
    group by run, direction
  ), pairs as (
    select q.first_id, q.body as question, q.started_at as asked_at,
           a.body as answer,
           case when a.body is null then null when a.has_staff then 'staff' else 'ai' end as answered_by,
           case when a.body is null then null else a.started_at end as answered_at
    from runs q
    left join runs a on a.run = q.run + 1 and a.direction = 'out'
    where q.direction = 'in' and q.body is not null
  ), saved as (
    insert into public.qa_pairs (shop_id, channel_id, conversation_id, question_message_id, kind,
                                 question, answer, answered_by, asked_at, answered_at, response_seconds)
    select v_conv.shop_id, v_conv.channel_id, v_conv.id, r.first_id, v_conv.kind,
           r.question, r.answer, r.answered_by, r.asked_at, r.answered_at,
           case when r.answered_at is null then null
                else greatest(0, extract(epoch from r.answered_at - r.asked_at))::integer end
    from pairs r
    on conflict (question_message_id) do update set
      -- A changed question loses its topic, so it is sorted again.
      topic = case when public.qa_pairs.question is distinct from excluded.question then null else public.qa_pairs.topic end,
      question = excluded.question,
      answer = excluded.answer,
      answered_by = excluded.answered_by,
      answered_at = excluded.answered_at,
      response_seconds = excluded.response_seconds
    returning question_message_id
  ), removed as (
    -- Pairs whose question no longer exists (for example the customer removed the comment).
    delete from public.qa_pairs p
    where p.conversation_id = p_conversation
      and p.question_message_id not in (select question_message_id from saved)
    returning 1
  )
  select count(*) into v_count from saved;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------- importing past chats

-- Starts an import for one channel, unless one is already running for it.
create or replace function public.start_import(p_shop uuid, p_channel uuid, p_since timestamptz, p_user uuid)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_channel public.channels;
  v_job uuid;
begin
  select * into v_channel from public.channels where id = p_channel and shop_id = p_shop;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'unknown_channel');
  end if;
  if v_channel.kind = 'webchat' then
    return jsonb_build_object('ok', false, 'reason', 'nothing_to_import');
  end if;

  select id into v_job from public.import_jobs
    where channel_id = p_channel and status in ('queued', 'scanning', 'reading', 'organizing');
  if found then
    return jsonb_build_object('ok', true, 'job_id', v_job, 'already_running', true);
  end if;

  insert into public.import_jobs (shop_id, channel_id, since, created_by)
    values (p_shop, p_channel, p_since, p_user) returning id into v_job;
  return jsonb_build_object('ok', true, 'job_id', v_job, 'already_running', false);
end;
$$;

-- Hands one unfinished import to a worker for p_seconds. Two workers never get the same job.
create or replace function public.claim_import_job(p_shop uuid, p_seconds integer default 45)
returns setof public.import_jobs
language plpgsql
security definer
set search_path = ''
as $$
begin
  return query
  update public.import_jobs j
    set locked_until = now() + make_interval(secs => p_seconds), updated_at = now()
  where j.id = (
    select id from public.import_jobs
    where status in ('queued', 'scanning', 'reading', 'organizing')
      and (p_shop is null or shop_id = p_shop)
      and (locked_until is null or locked_until < now())
      and (retry_at is null or retry_at <= now())
    order by created_at
    limit 1
    for update skip locked
  )
  returning j.*;
end;
$$;

-- Files one past chat with all its messages in a single call.
-- Unlike ingest_message it never adds unread counts and never reopens a thread.
--
-- p = { channel_id, thread_key, contact: { external_id, name, username },
--       messages: [ { external_id, direction, body, attachments, created_at } ] }
create or replace function public.ingest_history(p jsonb)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_channel public.channels;
  v_contact_id uuid;
  v_conv_id uuid;
  v_inserted integer;
  v_pairs integer;
begin
  select * into v_channel from public.channels where id = (p ->> 'channel_id')::uuid;
  if not found then
    return jsonb_build_object('ok', false, 'reason', 'unknown_channel');
  end if;

  insert into public.contacts (shop_id, channel_id, external_id, name, username)
    values (v_channel.shop_id, v_channel.id, p #>> '{contact,external_id}',
            p #>> '{contact,name}', p #>> '{contact,username}')
  on conflict (channel_id, external_id) do update
    set name = coalesce(excluded.name, public.contacts.name),
        username = coalesce(excluded.username, public.contacts.username)
  returning id into v_contact_id;

  insert into public.conversations (shop_id, channel_id, contact_id, kind, thread_key, status, imported)
    values (v_channel.shop_id, v_channel.id, v_contact_id, 'message', p ->> 'thread_key', 'closed', true)
  -- The thread already exists from live messages: leave its status and unread count alone.
  on conflict (channel_id, kind, thread_key) do update set thread_key = excluded.thread_key
  returning id into v_conv_id;

  perform set_config('aisalesman.importing', 'on', true);
  with rows as (
    insert into public.messages (shop_id, channel_id, conversation_id, direction, sender, body,
                                 attachments, external_id, created_at)
    select v_channel.shop_id, v_channel.id, v_conv_id,
           (m ->> 'direction')::public.message_direction,
           case when m ->> 'direction' = 'in' then 'customer' else 'staff' end::public.sender_kind,
           m ->> 'body', coalesce(m -> 'attachments', '[]'::jsonb), m ->> 'external_id',
           (m ->> 'created_at')::timestamptz
    from jsonb_array_elements(coalesce(p -> 'messages', '[]'::jsonb)) m
    where m ->> 'external_id' is not null
    on conflict (channel_id, external_id) do nothing
    returning 1
  )
  select count(*) into v_inserted from rows;

  if v_inserted > 0 then
    update public.conversations c set
      last_message_at = s.last_at,
      last_message_preview = s.preview,
      last_customer_message_at = s.last_in
    from (
      select max(created_at) as last_at,
             max(created_at) filter (where direction = 'in') as last_in,
             (array_agg(left(coalesce(nullif(btrim(body), ''), '[attachment]'), 140) order by created_at desc))[1] as preview
      from public.messages where conversation_id = v_conv_id and status = 'sent'
    ) s
    where c.id = v_conv_id;
  end if;

  perform set_config('aisalesman.importing', 'off', true);
  v_pairs := public.rebuild_qa_pairs(v_conv_id);
  return jsonb_build_object('ok', true, 'conversation_id', v_conv_id, 'inserted', v_inserted, 'pairs', v_pairs);
end;
$$;

-- Stores the topics the sorter chose for a batch of pairs.  p = [ { id, topic } ]
create or replace function public.set_pair_topics(p_shop uuid, p jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  update public.qa_pairs q set topic = t.topic
  from jsonb_to_recordset(p) as t(id uuid, topic text)
  where q.id = t.id and q.shop_id = p_shop;
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

-- ---------------------------------------------------------------- keeping pairs fresh for live chats
-- Every new live message (a customer's question, or the shop's answer from the inbox or from
-- Meta's own tools) pairs that thread again, so the training center keeps learning from today's
-- chats and not only from the import.
create or replace function public.pair_after_message()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  -- The import pairs a whole thread once, itself (see ingest_history).
  if current_setting('aisalesman.importing', true) = 'on' then
    return null;
  end if;
  perform public.rebuild_qa_pairs(new.conversation_id);
  return null;
end;
$$;

create trigger messages_pair_after_insert
  after insert on public.messages
  for each row
  when (new.status = 'sent')
  execute function public.pair_after_message();

-- ---------------------------------------------------------------- reading for the training screen

-- Totals for the training screen. Runs as the signed-in user, so row-level security applies.
create or replace function public.training_overview(p_shop uuid)
returns jsonb
language sql
stable
security invoker
set search_path = ''
as $$
  select jsonb_build_object(
    'pairs', (select count(*) from public.qa_pairs where shop_id = p_shop),
    'answered', (select count(*) from public.qa_pairs where shop_id = p_shop and answer is not null),
    'unsorted', (select count(*) from public.qa_pairs where shop_id = p_shop and topic is null),
    'threads', (select count(distinct conversation_id) from public.qa_pairs where shop_id = p_shop),
    'median_response_seconds', (
      select percentile_cont(0.5) within group (order by response_seconds)
      from public.qa_pairs where shop_id = p_shop and response_seconds is not null),
    'topics', coalesce((
      select jsonb_agg(t order by t.questions desc)
      from (
        select topic, count(*) as questions, count(answer) as answered,
               percentile_cont(0.5) within group (order by response_seconds) as median_response_seconds
        from public.qa_pairs
        where shop_id = p_shop and topic is not null
        group by topic
      ) t), '[]'::jsonb),
    'answers', coalesce((
      select jsonb_object_agg(status, n)
      from (select status, count(*) as n from public.learned_answers where shop_id = p_shop group by status) s
    ), '{}'::jsonb)
  );
$$;

-- Staff verdict on a drafted answer: Correct (approved), Fix (approved with new text) or Wrong (rejected).
create or replace function public.review_answer(p_id uuid, p_status text, p_answer text default null)
returns public.learned_answers
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_row public.learned_answers;
begin
  select * into v_row from public.learned_answers where id = p_id;
  if not found or not public.is_shop_member(v_row.shop_id) then
    raise exception 'Answer not found';
  end if;
  if p_status not in ('draft', 'approved', 'rejected') then
    raise exception 'Unknown status';
  end if;
  if p_answer is not null and char_length(btrim(p_answer)) not between 1 and 2000 then
    raise exception 'An answer needs 1 to 2,000 characters';
  end if;

  update public.learned_answers set
    status = p_status,
    answer = coalesce(nullif(btrim(p_answer), ''), answer),
    reviewed_by = (select auth.uid()),
    reviewed_at = now()
  where id = p_id
  returning * into v_row;
  return v_row;
end;
$$;

-- Replaces a topic's unreviewed drafts with a fresh set. Reviewed answers are never touched,
-- and a new draft that repeats an already reviewed question is skipped.
--   p_answers = [ { question, answer, note, evidence_count, example_pair_ids: [uuid] } ]
create or replace function public.save_learned_answers(p_shop uuid, p_topic text, p_answers jsonb)
returns integer
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_count integer;
begin
  delete from public.learned_answers where shop_id = p_shop and topic = p_topic and status = 'draft';

  insert into public.learned_answers (shop_id, topic, question, answer, draft_answer, note,
                                      evidence_count, example_pair_ids)
  select p_shop, p_topic, btrim(a.question), btrim(a.answer), btrim(a.answer), nullif(btrim(a.note), ''),
         coalesce(a.evidence_count, 0),
         coalesce((select array_agg(e::uuid) from jsonb_array_elements_text(coalesce(a.example_pair_ids, '[]'::jsonb)) e), '{}')
  from jsonb_to_recordset(p_answers)
       as a(question text, answer text, note text, evidence_count integer, example_pair_ids jsonb)
  where btrim(coalesce(a.question, '')) <> '' and btrim(coalesce(a.answer, '')) <> ''
    and not exists (
      select 1 from public.learned_answers k
      where k.shop_id = p_shop and k.topic = p_topic and lower(btrim(k.question)) = lower(btrim(a.question))
    );
  get diagnostics v_count = row_count;
  return v_count;
end;
$$;

revoke all on function public.rebuild_qa_pairs(uuid) from public, anon, authenticated;
revoke all on function public.start_import(uuid, uuid, timestamptz, uuid) from public, anon, authenticated;
revoke all on function public.claim_import_job(uuid, integer) from public, anon, authenticated;
revoke all on function public.ingest_history(jsonb) from public, anon, authenticated;
revoke all on function public.set_pair_topics(uuid, jsonb) from public, anon, authenticated;
revoke all on function public.save_learned_answers(uuid, text, jsonb) from public, anon, authenticated;
revoke all on function public.pair_after_message() from public, anon, authenticated;
revoke all on function public.training_overview(uuid) from public, anon;
revoke all on function public.review_answer(uuid, text, text) from public, anon;
grant execute on function public.rebuild_qa_pairs(uuid) to service_role;
grant execute on function public.start_import(uuid, uuid, timestamptz, uuid) to service_role;
grant execute on function public.claim_import_job(uuid, integer) to service_role;
grant execute on function public.ingest_history(jsonb) to service_role;
grant execute on function public.set_pair_topics(uuid, jsonb) to service_role;
grant execute on function public.save_learned_answers(uuid, text, jsonb) to service_role;
grant execute on function public.training_overview(uuid) to authenticated, service_role;
grant execute on function public.review_answer(uuid, text, text) to authenticated;

-- Progress of an import shows live on the training screen.
do $$
begin
  if exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    alter publication supabase_realtime add table public.import_jobs;
  end if;
end;
$$;
