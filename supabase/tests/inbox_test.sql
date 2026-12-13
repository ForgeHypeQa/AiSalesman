-- Tests for the unified inbox schema: filing messages, replies, and who can see what.
-- Run with tools/test_database.sh. Each check prints PASS, or stops the run with FAIL.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

create schema test;
grant usage on schema test to anon, authenticated, service_role;
create function test.ok(p_pass boolean, p_name text) returns void language plpgsql as $$
begin
  if p_pass is not true then raise exception 'FAIL: %', p_name; end if;
  raise notice 'PASS: %', p_name;
end $$;
-- Runs a statement and reports whether it was refused.
create function test.refused(p_sql text) returns boolean language plpgsql as $$
begin
  execute p_sql;
  return false;
exception when insufficient_privilege or raise_exception then
  return true;
end $$;
grant execute on all functions in schema test to anon, authenticated, service_role;

insert into auth.users (id, email) values
  ('aaaaaaaa-0000-0000-0000-000000000001', 'owner-a@example.test'),
  ('bbbbbbbb-0000-0000-0000-000000000002', 'owner-b@example.test');

-- ------------------------------------------------------------ shop setup (as signed-in users)
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select create_shop('Shop A') as shop_a \gset
select test.ok((select count(*) = 1 from shops), 'owner A sees exactly their own shop');
select test.ok((select role = 'owner' from shop_members), 'creator becomes the owner');
select test.ok((select count(*) = 1 from channels where kind = 'webchat' and external_id ~ '^wk_[a-f0-9]{32}$'), 'a new shop gets a website chat channel');
select test.ok(test.refused($$select create_shop('Second shop')$$), 'one account cannot create a second shop');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
select create_shop('Shop B') as shop_b \gset
select test.ok((select count(*) = 1 from shops where name = 'Shop B'), 'owner B sees only Shop B');
reset role;

-- ------------------------------------------------------------ connecting pages (as the server)
set role service_role;
select test.ok((connect_channel(:'shop_a', 'messenger', 'PAGE1', 'Page One', '{}', 'token-1') ->> 'ok')::boolean, 'a page connects to shop A');
select test.ok(connect_channel(:'shop_b', 'messenger', 'PAGE1', 'Page One', '{}', 'token-x') ->> 'reason' = 'connected_to_another_shop', 'the same page cannot be connected to a second shop');
select test.ok((select access_token = 'token-1' from channel_secrets s join channels c on c.id = s.channel_id where c.external_id = 'PAGE1'), 'the refused attempt did not replace the token');
update channels set status = 'needs_reconnect' where external_id = 'PAGE1';
select test.ok((connect_channel(:'shop_a', 'messenger', 'PAGE1', 'Page One', '{}', 'token-2') ->> 'ok')::boolean, 'reconnecting the same shop works');
select test.ok((select c.status = 'active' and s.access_token = 'token-2' from channel_secrets s join channels c on c.id = s.channel_id where c.external_id = 'PAGE1'), 'reconnecting restores the status and stores the new token');
select test.ok((connect_channel(:'shop_a', 'instagram', 'IG1', '@shopa', '{"page_id":"PAGE1"}', 'token-2') ->> 'ok')::boolean, 'an Instagram account connects');
select test.ok((connect_channel(:'shop_b', 'messenger', 'PAGE2', 'Page Two', '{}', 'token-b') ->> 'ok')::boolean, 'shop B connects its own page');

-- ------------------------------------------------------------ filing messages
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"message","thread_key":"PSID1",
  "contact":{"external_id":"PSID1"},
  "message":{"external_id":"m_1","direction":"in","sender":"customer","body":"Price koto?","attachments":[],"created_at":"2026-12-13T10:00:00Z"}}') as r1 \gset
select test.ok((:'r1'::jsonb ->> 'ok')::boolean and not (:'r1'::jsonb ->> 'duplicate')::boolean, 'a Messenger message is filed');
select (:'r1'::jsonb ->> 'conversation_id') as conv1 \gset
select test.ok((select unread_count = 1 and last_message_preview = 'Price koto?' and status = 'open' from conversations where id = :'conv1'), 'the thread shows 1 unread and the preview');

select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"message","thread_key":"PSID1",
  "contact":{"external_id":"PSID1"},
  "message":{"external_id":"m_1","direction":"in","sender":"customer","body":"Price koto?","attachments":[],"created_at":"2026-12-13T10:00:00Z"}}') as r1b \gset
select test.ok((:'r1b'::jsonb ->> 'duplicate')::boolean, 'the same delivery twice is recognised as a duplicate');
select test.ok((select unread_count = 1 from conversations where id = :'conv1') and (select count(*) = 1 from messages where conversation_id = :'conv1'), 'a duplicate adds no message and no unread');

select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"message","thread_key":"PSID1",
  "contact":{"external_id":"PSID1","name":"Tanvir Ahmed"},
  "message":{"external_id":"m_0","direction":"in","sender":"customer","body":"Hello","attachments":[],"created_at":"2026-12-13T09:00:00Z"}}') \gset
select test.ok((select last_message_preview = 'Price koto?' and unread_count = 2 from conversations where id = :'conv1'), 'an older message arriving late does not replace the newest preview');
select test.ok((select name = 'Tanvir Ahmed' from contacts where external_id = 'PSID1'), 'the contact name is filled in when it arrives later');

select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"message","thread_key":"PSID1",
  "contact":{"external_id":"PSID1"},
  "message":{"external_id":"m_2","direction":"out","sender":"staff","body":"1,850 taka","attachments":[],"created_at":"2026-12-13T10:05:00Z"}}') \gset
select test.ok((select unread_count = 2 and last_message_preview = '1,850 taka' and name = 'Tanvir Ahmed' from conversations c join contacts k on k.id = c.contact_id where c.id = :'conv1'), 'a reply sent from Meta is filed without adding unread or erasing the name');

select test.ok(ingest_message('{"channel_kind":"messenger","channel_external_id":"NOPE","kind":"message","thread_key":"X","contact":{"external_id":"X"},"message":{"external_id":"m_x","body":"hi"}}') ->> 'reason' = 'unknown_channel', 'a message for an unconnected page is refused');

-- attachments only
select ingest_message('{"channel_kind":"instagram","channel_external_id":"IG1","kind":"message","thread_key":"IGSID1",
  "contact":{"external_id":"IGSID1","username":"sadia.i"},
  "message":{"external_id":"ig_m1","direction":"in","sender":"customer","body":null,"attachments":[{"type":"image","url":"https://example.test/p.jpg"}],"created_at":"2026-12-13T10:10:00Z"}}') as r_ig \gset
select test.ok((select last_message_preview = '[attachment]' from conversations where id = (:'r_ig'::jsonb ->> 'conversation_id')::uuid), 'a photo-only Instagram message gets a placeholder preview');

-- ------------------------------------------------------------ comment threads
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"comment","thread_key":"POST9:USER7",
  "title":"Comment on a Facebook post","post_url":"https://facebook.com/post9",
  "contact":{"external_id":"USER7","name":"Nusrat Jahan"},
  "message":{"external_id":"POST9_C1","direction":"in","sender":"customer","body":"Size M ache?","attachments":[],"created_at":"2026-12-13T11:00:00Z"}}') as r_c \gset
select (:'r_c'::jsonb ->> 'conversation_id') as conv_c \gset
select test.ok((select kind = 'comment' and post_url = 'https://facebook.com/post9' from conversations where id = :'conv_c'), 'a Facebook comment opens a comment thread with the post link');
select test.ok(:'conv_c' <> :'conv1', 'comments and messages stay in separate threads');

select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"comment","parent_external_id":"POST9_C1",
  "message":{"external_id":"POST9_C2","direction":"out","sender":"staff","body":"Ji, ache","attachments":[],"reply_mode":"public","created_at":"2026-12-13T11:02:00Z"}}') as r_c2 \gset
select test.ok(:'r_c2'::jsonb ->> 'conversation_id' = :'conv_c', 'a page reply written in Meta lands in the thread of the comment it answers');
select test.ok(ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"comment","parent_external_id":"MISSING","message":{"external_id":"POST9_C3","direction":"out","sender":"staff","body":"x"}}') ->> 'reason' = 'unknown_thread', 'a page reply to a comment we never saw is skipped');

select test.ok(amend_message('messenger', 'PAGE1', 'POST9_C1', 'Size L ache?', false), 'an edited comment is found');
select test.ok((select body = 'Size L ache?' from messages where external_id = 'POST9_C1'), 'the edit replaces the text');
select test.ok(amend_message('messenger', 'PAGE1', 'POST9_C1', null, true), 'a removed comment is found');
select test.ok((select deleted_at is not null and body = 'Size L ache?' from messages where external_id = 'POST9_C1'), 'the removed comment is marked as removed and keeps its text for the record');
select test.ok(not amend_message('messenger', 'PAGE2', 'POST9_C1', 'hack', false), 'another page cannot amend this comment');

-- ------------------------------------------------------------ replies from the inbox
select record_reply(:'conv1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Delivery 2 din', 'm_3', null, 'sent', null) as reply1 \gset
select test.ok((select unread_count = 0 and last_message_preview = 'Delivery 2 din' from conversations where id = :'conv1'), 'replying clears unread and updates the preview');
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"message","thread_key":"PSID1","contact":{"external_id":"PSID1"},
  "message":{"external_id":"m_3","direction":"out","sender":"staff","body":"Delivery 2 din","attachments":[]}}') as r_echo \gset
select test.ok((:'r_echo'::jsonb ->> 'duplicate')::boolean, 'the webhook echo of our own reply is not filed twice');

-- echo first, then our record: one row, with the staff member attached
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"message","thread_key":"PSID1","contact":{"external_id":"PSID1"},
  "message":{"external_id":"m_4","direction":"out","sender":"staff","body":"Thanks","attachments":[]}}') \gset
select record_reply(:'conv1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Thanks', 'm_4', null, 'sent', null) \gset
select test.ok((select count(*) = 1 and bool_and(sent_by = 'aaaaaaaa-0000-0000-0000-000000000001') from messages where external_id = 'm_4'), 'when the echo arrives first, the reply still shows who sent it');

select record_reply(:'conv1', 'aaaaaaaa-0000-0000-0000-000000000001', 'Will fail', null, null, 'failed', 'Meta refused') \gset
select test.ok((select last_message_preview = 'Thanks' from conversations where id = :'conv1'), 'a failed reply does not become the preview');

update conversations set status = 'closed' where id = :'conv1';
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE1","kind":"message","thread_key":"PSID1","contact":{"external_id":"PSID1"},
  "message":{"external_id":"m_5","direction":"in","sender":"customer","body":"Order korbo","attachments":[]}}') \gset
select test.ok((select status = 'open' and unread_count = 1 from conversations where id = :'conv1'), 'a new customer message reopens a closed thread');

-- shop B data, to prove isolation below
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE2","kind":"message","thread_key":"PSID9","contact":{"external_id":"PSID9","name":"B customer"},
  "message":{"external_id":"b_1","direction":"in","sender":"customer","body":"Secret of shop B","attachments":[]}}') as r_b \gset
select (:'r_b'::jsonb ->> 'conversation_id') as conv_b \gset
reset role;

-- ------------------------------------------------------------ who can see what
set role authenticated;
select set_config('request.jwt.claims', '{"sub":"aaaaaaaa-0000-0000-0000-000000000001"}', false);
select test.ok((select count(*) = 3 from conversations), 'owner A sees shop A''s three threads');
select test.ok((select count(*) = 0 from conversations where id = :'conv_b'), 'owner A cannot see shop B''s thread');
select test.ok((select count(*) = 0 from messages where body = 'Secret of shop B'), 'owner A cannot read shop B''s messages');
select test.ok((select count(*) = 0 from contacts where name = 'B customer'), 'owner A cannot see shop B''s customers');
select test.ok((select count(*) = 3 from channels), 'owner A sees only shop A''s channels');
select test.ok(test.refused('select access_token from channel_secrets'), 'staff cannot read page tokens');
select test.ok(test.refused('select * from webhook_failures'), 'staff cannot read webhook failures');
select test.ok(test.refused($$select ingest_message('{}')$$), 'staff cannot call the filing function directly');
select test.ok(test.refused($$select record_reply(gen_random_uuid(), gen_random_uuid(), 'x', null, null, 'sent', null)$$), 'staff cannot forge a reply record');
select test.ok(test.refused($$select connect_channel(gen_random_uuid(), 'messenger', 'P', 'P', '{}', 't')$$), 'staff cannot connect a page behind the server''s back');
select test.ok(test.refused($$insert into messages (shop_id, channel_id, conversation_id, direction, sender, body) select shop_id, channel_id, id, 'in', 'customer', 'fake' from conversations limit 1$$), 'staff cannot insert messages');
select test.ok(test.refused($$update conversations set last_message_preview = 'tampered'$$), 'staff cannot rewrite a thread''s preview');
select test.ok(test.refused($$update conversations set shop_id = gen_random_uuid()$$), 'staff cannot move a thread to another shop');

update conversations set status = 'closed', unread_count = 0 where id = :'conv1';
select test.ok((select status = 'closed' from conversations where id = :'conv1'), 'staff can close their own thread');
update conversations set status = 'closed' where id = :'conv_b';
reset role;
select test.ok((select status = 'open' from conversations where id = :'conv_b'), 'owner A closing shop B''s thread changes nothing');

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000002"}', false);
select test.ok((select count(*) = 1 from conversations) and (select count(*) = 1 from messages), 'owner B sees only shop B''s thread and message');
reset role;

set role anon;
select set_config('request.jwt.claims', '', false);
select test.ok(test.refused('select * from conversations'), 'a visitor who is not signed in cannot read conversations');
select test.ok(test.refused($$select create_shop('x')$$), 'a visitor who is not signed in cannot create a shop');
reset role;

\echo ALL DATABASE CHECKS PASSED
