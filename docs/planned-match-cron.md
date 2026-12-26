# Automatic planned-match updates

The production cron calls `GET /api/cron/planned-matches` on `*/5 * * * *`
(every five minutes, UTC). It runs on the server even when nobody has the admin
page open. Scheduled invocations are best effort, not a guarantee of exact timing.

## Before releasing

1. In the project's Environment Variables settings, add `CRON_SECRET` for
   Production. Generate at least 16 random letters/numbers and enter the value
   yourself. Do not put it in source control, logs or chat.
2. Merge and deploy this change to production after setting the variable.
   Editing the variable after deployment requires another deployment.
3. Check the job's invocation logs under Schedules > Cron Jobs after the next
   five-minute tick. Expect 200 and `skipped: false`; `skipped: true` means an
   existing run held the lock. Missing or incorrect authorization returns 401
   without performing work. Failures return 503 and log a fixed error event.

The job also needs the existing Supabase server credentials and
`KV_REST_API_URL` / `KV_REST_API_TOKEN`. It fails closed when the Redis lock is
unavailable. Preview deployments do not execute the schedule automatically.

## Behavior

This automates the existing **Sasisha matokeo yaliyopangwa** action, not the
external football-feed refresh. It updates due `lagobet_events` that already
have both planned full-time scores: before kickoff nothing changes, during
play scores/minutes advance according to the existing simulation, and at minute
90 the existing final-score/grading/settlement pipeline runs. It does not create
new matches, invent new final scores, or modify the separate private
`lagobet_admin_simulated_matches` table.

The manual admin button remains available. Manual and scheduled runs share a
Redis lease and the existing per-process deduplication. The lease expires after
120 seconds, beyond the 60-second function maximum; database requests use a
45-second abort budget. Owner-checked release cannot delete another run's lease.
Cleanup failure leaves the lease to expire naturally. Existing pending-result
filters and database settlement RPCs are retained; no payout formula changes.

The existing work limits remain: up to 100 due matches, 1,000 pending selections
and 500 placed bets per run. Later invocations retry outstanding work after a
missed/failed run. Existing frontend feed polling controls when a viewer sees
updated rows; this change does not automatically reload the admin page.

Verify the live match transitions and settlement once with controlled test
fixtures before relying on unattended processing of real wagers. A READY build
or an unauthorized-route check does not prove live database settlement behavior.
