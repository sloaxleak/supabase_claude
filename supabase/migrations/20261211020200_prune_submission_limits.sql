create extension if not exists pg_cron;
revoke all on schema cron from public, anon, authenticated;

select cron.schedule('localpulse-prune-submission-limits', '* * * * *', $job$
  update private.submission_limits as limits
  set activations = array(
    select activated_at from unnest(limits.activations) as activated_at
    where activated_at > statement_timestamp() - interval '10 minutes'
  )
  where exists (
    select 1 from unnest(limits.activations) as activated_at
    where activated_at <= statement_timestamp() - interval '10 minutes'
  );
$job$);
