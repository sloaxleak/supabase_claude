begin;
create extension if not exists pgtap with schema extensions;
set local search_path = public, extensions;
select plan(5);

insert into auth.users (id, is_anonymous) values
  ('00000000-0000-4000-8000-000000000011', true),
  ('00000000-0000-4000-8000-000000000012', true);

insert into private.submission_limits (reporter_id, activations) values
  ('00000000-0000-4000-8000-000000000011',
    array[now() - interval '20 minutes', now() - interval '2 minutes']),
  ('00000000-0000-4000-8000-000000000012',
    array[now() - interval '20 minutes']);

select is(
  (select schedule from cron.job where jobname = 'localpulse-prune-submission-limits' and active),
  '* * * * *', 'the rate-limit cleanup runs every minute'
);
select ok(not has_schema_privilege('anon', 'cron', 'USAGE')
          and not has_schema_privilege('authenticated', 'cron', 'USAGE'),
  'clients cannot access cron');
select lives_ok(
  (select command from cron.job where jobname = 'localpulse-prune-submission-limits'),
  'the scheduled command prunes without a client submission'
);
select is(
  (select activations from private.submission_limits where reporter_id = '00000000-0000-4000-8000-000000000011'),
  array[now() - interval '2 minutes'], 'pruning preserves activations inside the rate window'
);
select is(
  (select activations from private.submission_limits where reporter_id = '00000000-0000-4000-8000-000000000012'),
  '{}'::timestamptz[], 'pruning removes all expired timestamps for an inactive identity'
);

select * from finish();
rollback;
