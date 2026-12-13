-- Tests for the training center: importing past chats, pairing questions with answers,
-- import jobs, drafted answers, and who can see what. Run with tools/test_database.sh.
\set ON_ERROR_STOP on
\set QUIET on
set client_min_messages = notice;

insert into auth.users (id, email) values
  ('cccccccc-0000-0000-0000-000000000003', 'owner-c@example.test'),
  ('dddddddd-0000-0000-0000-000000000004', 'owner-d@example.test');

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
select create_shop('Shop C') as shop_c \gset
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000004"}', false);
select create_shop('Shop D') as shop_d \gset
reset role;

set role service_role;
select (connect_channel(:'shop_c', 'messenger', 'PAGE7', 'Page Seven', '{}', 'token-7') ->> 'channel_id') as page7 \gset
select (connect_channel(:'shop_d', 'messenger', 'PAGE8', 'Page Eight', '{}', 'token-8') ->> 'channel_id') as page8 \gset
select id as webchat_c from channels where shop_id = :'shop_c' and kind = 'webchat' \gset

-- ------------------------------------------------------------ import jobs
select start_import(:'shop_c', :'page7', now() - interval '12 months', 'cccccccc-0000-0000-0000-000000000003') as j1 \gset
select test.ok((:'j1'::jsonb ->> 'ok')::boolean and not (:'j1'::jsonb ->> 'already_running')::boolean, 'an import starts for a connected page');
select (:'j1'::jsonb ->> 'job_id') as job1 \gset
select start_import(:'shop_c', :'page7', now() - interval '3 months', null) as j1b \gset
select test.ok((:'j1b'::jsonb ->> 'already_running')::boolean and :'j1b'::jsonb ->> 'job_id' = :'job1', 'a second start returns the import that is already running');
select test.ok(start_import(:'shop_c', :'webchat_c', now(), null) ->> 'reason' = 'nothing_to_import', 'website chat has no past chats to import');
select test.ok(start_import(:'shop_c', :'page8', now(), null) ->> 'reason' = 'unknown_channel', 'a shop cannot import another shop''s page');

select count(*) as claimed from claim_import_job(:'shop_c') \gset
select test.ok(:claimed = 1, 'a worker can claim the queued import');
select count(*) as claimed from claim_import_job(:'shop_c') \gset
select test.ok(:claimed = 0, 'a second worker cannot claim it while it is held');
select count(*) as claimed from claim_import_job(null) \gset
select test.ok(:claimed = 0, 'the all-shops worker cannot claim it either');
update import_jobs set locked_until = now() - interval '1 second', retry_at = now() + interval '5 minutes' where id = :'job1';
select count(*) as claimed from claim_import_job(:'shop_c') \gset
select test.ok(:claimed = 0, 'an import told to wait by Meta is not claimed early');
update import_jobs set retry_at = null where id = :'job1';
select count(*) as claimed from claim_import_job(:'shop_d') \gset
select test.ok(:claimed = 0, 'another shop''s worker does not get this import');
select count(*) as claimed from claim_import_job(:'shop_c', 1) \gset
select test.ok(:claimed = 1, 'once the hold runs out, the import can be claimed again');
update import_jobs set status = 'done', finished_at = now() where id = :'job1';
select count(*) as claimed from claim_import_job(:'shop_c') \gset
select test.ok(:claimed = 0, 'a finished import is never claimed');
select test.ok((start_import(:'shop_c', :'page7', now() - interval '3 months', null) ->> 'already_running')::boolean = false, 'after it finishes, a new import can start');

-- ------------------------------------------------------------ filing a past chat
select ingest_history(jsonb_build_object('channel_id', :'page7', 'thread_key', 'PSID70',
  'contact', jsonb_build_object('external_id', 'PSID70', 'name', 'Rina Begum'),
  'messages', '[
    {"external_id":"h1","direction":"in","body":"Price koto?","created_at":"2026-11-01T10:00:00Z"},
    {"external_id":"h2","direction":"in","body":"Lal ta","created_at":"2026-11-01T10:01:00Z"},
    {"external_id":"h3","direction":"out","body":"1,850 taka","created_at":"2026-11-01T10:05:00Z"},
    {"external_id":"h4","direction":"out","body":"Delivery 70 taka","created_at":"2026-11-01T10:06:00Z"},
    {"external_id":"h5","direction":"in","body":"Size M ache?","created_at":"2026-11-01T11:00:00Z"},
    {"external_id":"h6","direction":"out","body":"Ji ache","created_at":"2026-11-01T11:30:00Z"},
    {"external_id":"h7","direction":"in","body":"Thanks","created_at":"2026-11-01T12:00:00Z"}
  ]'::jsonb)) as h \gset
select (:'h'::jsonb ->> 'conversation_id') as conv_h \gset
select test.ok((:'h'::jsonb ->> 'inserted')::int = 7 and (:'h'::jsonb ->> 'pairs')::int = 3, 'a past chat files 7 messages and finds 3 questions');
select test.ok((select status = 'closed' and imported and unread_count = 0 from conversations where id = :'conv_h'), 'an imported chat starts closed, with nothing unread');
select test.ok((select last_message_preview = 'Thanks' and last_message_at = '2026-11-01T12:00:00Z' and last_customer_message_at = '2026-11-01T12:00:00Z' from conversations where id = :'conv_h'), 'the thread keeps the original dates and the latest preview');
select test.ok((select name = 'Rina Begum' from contacts where external_id = 'PSID70'), 'the customer''s name is saved');

select test.ok((select question = E'Price koto?\nLal ta' and answer = E'1,850 taka\nDelivery 70 taka' and response_seconds = 300 and answered_by = 'staff'
                from qa_pairs where conversation_id = :'conv_h' order by asked_at limit 1), 'messages in a row are joined into one question and one answer, with the reply time');
select test.ok((select question = 'Size M ache?' and answer = 'Ji ache' and response_seconds = 1800 from qa_pairs where conversation_id = :'conv_h' order by asked_at offset 1 limit 1), 'the second question is paired with its own answer');
select test.ok((select question = 'Thanks' and answer is null and response_seconds is null from qa_pairs where conversation_id = :'conv_h' order by asked_at offset 2 limit 1), 'a message nobody answered is kept as unanswered');

select ingest_history(jsonb_build_object('channel_id', :'page7', 'thread_key', 'PSID70', 'contact', jsonb_build_object('external_id', 'PSID70'),
  'messages', '[{"external_id":"h1","direction":"in","body":"Price koto?","created_at":"2026-11-01T10:00:00Z"},{"external_id":"h7","direction":"in","body":"Thanks","created_at":"2026-11-01T12:00:00Z"}]'::jsonb)) as h2 \gset
select test.ok((:'h2'::jsonb ->> 'inserted')::int = 0 and (select count(*) = 7 from messages where conversation_id = :'conv_h') and (select count(*) = 3 from qa_pairs where conversation_id = :'conv_h'), 'importing the same chat again adds nothing');
select test.ok((select name = 'Rina Begum' from contacts where external_id = 'PSID70'), 'a later import without a name does not erase the name');
select test.ok(ingest_history('{"channel_id":"00000000-0000-0000-0000-000000000000","thread_key":"x","contact":{"external_id":"x"},"messages":[]}') ->> 'reason' = 'unknown_channel', 'history for an unknown channel is refused');

-- ------------------------------------------------------------ topics
select id as pair1 from qa_pairs where conversation_id = :'conv_h' order by asked_at limit 1 \gset
select id as pair3 from qa_pairs where conversation_id = :'conv_h' order by asked_at offset 2 limit 1 \gset
select test.ok(set_pair_topics(:'shop_c', jsonb_build_array(jsonb_build_object('id', :'pair1', 'topic', 'price'), jsonb_build_object('id', :'pair3', 'topic', 'other'))) = 2, 'topics are stored for a batch of questions');
select test.ok(set_pair_topics(:'shop_d', jsonb_build_array(jsonb_build_object('id', :'pair1', 'topic', 'hacked'))) = 0 and (select topic = 'price' from qa_pairs where id = :'pair1'), 'another shop cannot change these topics');

-- ------------------------------------------------------------ live messages keep the pairs fresh
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE7","kind":"message","thread_key":"PSID70","contact":{"external_id":"PSID70"},
  "message":{"external_id":"live1","direction":"in","sender":"customer","body":"Kobe pabo?","attachments":[]}}') \gset
select test.ok((select status = 'open' and unread_count = 1 from conversations where id = :'conv_h'), 'a new live message reopens the imported chat');
select test.ok((select question = E'Thanks\nKobe pabo?' and answer is null and topic is null from qa_pairs where id = :'pair3'), 'the live message joins the open question, which is sorted again');
select test.ok((select topic = 'price' from qa_pairs where id = :'pair1'), 'unchanged questions keep their topic');
select record_reply(:'conv_h', 'cccccccc-0000-0000-0000-000000000003', 'Kal pathabo', 'live2', null, 'sent', null) \gset
select test.ok((select answer = 'Kal pathabo' and answered_by = 'staff' and response_seconds is not null from qa_pairs where id = :'pair3'), 'a reply from the inbox completes the pair');
select record_reply(:'conv_h', 'cccccccc-0000-0000-0000-000000000003', 'Not delivered', null, null, 'failed', 'Meta refused') \gset
select test.ok((select answer = 'Kal pathabo' from qa_pairs where id = :'pair3'), 'a reply that failed to send is not counted as an answer');

-- a removed question disappears; its answer joins the answer before it
select amend_message('messenger', 'PAGE7', 'h5', null, true) \gset
select test.ok(rebuild_qa_pairs(:'conv_h') = 2, 'pairing again after a removal finds two questions');
select test.ok((select count(*) = 2 from qa_pairs where conversation_id = :'conv_h'), 'a removed customer message no longer counts as a question');
select test.ok((select answer = E'1,850 taka\nDelivery 70 taka\nJi ache' and topic = 'price' from qa_pairs where id = :'pair1'), 'the answers around it are joined, and the topic is kept');

-- comments are paired too
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE7","kind":"comment","thread_key":"POST1:U1","contact":{"external_id":"U1","name":"Mim"},
  "message":{"external_id":"P1_C1","direction":"in","sender":"customer","body":"pp","attachments":[],"created_at":"2026-12-13T08:00:00Z"}}') \gset
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE7","kind":"comment","parent_external_id":"P1_C1",
  "message":{"external_id":"P1_C2","direction":"out","sender":"staff","body":"Inbox e details dilam","attachments":[],"reply_mode":"public","created_at":"2026-12-13T08:10:00Z"}}') \gset
select test.ok((select kind = 'comment' and answer = 'Inbox e details dilam' and response_seconds = 600 from qa_pairs where question = 'pp'), 'a comment and the page''s reply form a pair');

-- an answer written only by the AI is marked as such
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE7","kind":"message","thread_key":"PSID71","contact":{"external_id":"PSID71"},
  "message":{"external_id":"ai_q","direction":"in","sender":"customer","body":"Open ache?","attachments":[],"created_at":"2026-12-13T08:00:00Z"}}') \gset
select ingest_message('{"channel_kind":"messenger","channel_external_id":"PAGE7","kind":"message","thread_key":"PSID71","contact":{"external_id":"PSID71"},
  "message":{"external_id":"ai_a","direction":"out","sender":"ai","body":"Ji, 10 ta theke 8 ta","attachments":[],"created_at":"2026-12-13T08:00:05Z"}}') \gset
select test.ok((select answered_by = 'ai' from qa_pairs where question = 'Open ache?'), 'an answer given by the AI is not mistaken for a staff answer');

-- shop D gets one pair of its own
select ingest_history(jsonb_build_object('channel_id', :'page8', 'thread_key', 'PSID80', 'contact', jsonb_build_object('external_id', 'PSID80'),
  'messages', '[{"external_id":"d1","direction":"in","body":"Shop D secret question","created_at":"2026-11-01T10:00:00Z"},{"external_id":"d2","direction":"out","body":"Shop D secret answer","created_at":"2026-11-01T10:02:00Z"}]'::jsonb)) \gset

-- ------------------------------------------------------------ drafted answers
select test.ok(save_learned_answers(:'shop_c', 'price', jsonb_build_array(
  jsonb_build_object('question', 'Price koto?', 'answer', '1,850 taka', 'note', 'Seen in 4 chats', 'evidence_count', 4, 'example_pair_ids', jsonb_build_array(:'pair1')),
  jsonb_build_object('question', 'Discount ache?', 'answer', 'Na', 'evidence_count', 2, 'example_pair_ids', '[]'::jsonb),
  jsonb_build_object('question', '  ', 'answer', 'empty question is skipped')
)) = 2, 'two drafted answers are saved and an empty one is skipped');
select id as ans1 from learned_answers where shop_id = :'shop_c' and question = 'Price koto?' \gset
select test.ok((select status = 'draft' and evidence_count = 4 and example_pair_ids = array[:'pair1'::uuid] from learned_answers where id = :'ans1'), 'a draft keeps its evidence');
reset role;

set role authenticated;
select set_config('request.jwt.claims', '{"sub":"dddddddd-0000-0000-0000-000000000004"}', false);
select test.ok(test.refused(format('select review_answer(%L, ''approved'')', :'ans1')), 'another shop''s owner cannot review this answer');
select test.ok((select count(*) = 0 from learned_answers where shop_id = :'shop_c') and (select count(*) = 0 from qa_pairs where shop_id = :'shop_c') and (select count(*) = 0 from import_jobs where shop_id = :'shop_c'), 'another shop''s owner sees none of shop C''s training data');
select test.ok((training_overview(:'shop_c') ->> 'pairs')::int = 0, 'another shop''s owner gets empty totals for shop C');
select test.ok((select count(*) = 1 from qa_pairs), 'owner D sees only shop D''s one question');

select set_config('request.jwt.claims', '{"sub":"cccccccc-0000-0000-0000-000000000003"}', false);
select test.ok((select status = 'approved' and answer = '1,950 taka' and draft_answer = '1,850 taka' and reviewed_by = 'cccccccc-0000-0000-0000-000000000003'
                from review_answer(:'ans1', 'approved', '1,950 taka')), 'staff can fix and approve an answer; the first draft is kept for comparison');
select test.ok(test.refused(format('select review_answer(%L, ''published'')', :'ans1')), 'an unknown status is refused');
select test.ok(test.refused(format('update learned_answers set answer = ''x'' where id = %L', :'ans1')), 'staff cannot edit answers outside the review function');
select test.ok(test.refused($$insert into learned_answers (shop_id, topic, question, answer, draft_answer) select id, 't', 'q', 'a', 'a' from shops$$), 'staff cannot insert answers directly');
select test.ok(test.refused('select * from import_threads'), 'staff cannot read the import work list');
select test.ok(test.refused($$select ingest_history('{}')$$) and test.refused($$select claim_import_job(null)$$) and test.refused($$select set_pair_topics(gen_random_uuid(), '[]')$$), 'staff cannot call the import functions directly');
select test.ok(test.refused($$update qa_pairs set answer = 'tampered'$$), 'staff cannot rewrite what was said in past chats');

select training_overview(:'shop_c') as o \gset
select test.ok((:'o'::jsonb ->> 'pairs')::int = 4 and (:'o'::jsonb ->> 'answered')::int = 4 and (:'o'::jsonb ->> 'threads')::int = 3, 'totals count shop C''s four questions in three chats');
select test.ok((:'o'::jsonb #>> '{topics,0,topic}') = 'price' and (:'o'::jsonb #>> '{answers,approved}')::int = 1 and (:'o'::jsonb #>> '{answers,draft}')::int = 1, 'totals list topics and how many answers are approved or waiting');
select test.ok((select count(*) = 2 from import_jobs), 'owner C can follow their own imports');
reset role;

set role service_role;
select test.ok(save_learned_answers(:'shop_c', 'price', jsonb_build_array(
  jsonb_build_object('question', 'price koto?', 'answer', '2,500 taka', 'evidence_count', 9),
  jsonb_build_object('question', 'Wholesale price?', 'answer', 'Inbox korun', 'evidence_count', 3)
)) = 1, 'learning again adds only the new question');
select test.ok((select answer = '1,950 taka' and status = 'approved' from learned_answers where id = :'ans1'), 'an approved answer is never overwritten by a new draft');
select test.ok((select count(*) = 0 from learned_answers where question = 'Discount ache?') and (select count(*) = 2 from learned_answers where shop_id = :'shop_c'), 'old unreviewed drafts are replaced');
reset role;

\echo ALL TRAINING CHECKS PASSED
