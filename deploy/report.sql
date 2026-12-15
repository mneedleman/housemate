-- Usage stats: totals now, and how many of each are new in the last 7 days.
-- `deploy/prod.sh report` runs this against production. It only reads (the transaction is
-- read-only and rolled back), so it's safe to run by hand too:
--   docker compose -f docker-compose.prod.yml --env-file ../.env exec -T db \
--     psql -U postgres -X -q housemate_production < deploy/report.sql
--
-- Tasks and leftovers in the recovery bin (deleted_at set) aren't counted as live.
-- A blank cell means the number doesn't apply.
BEGIN READ ONLY;

\pset null ''
\pset footer off

SELECT to_char(now() AT TIME ZONE 'UTC', 'YYYY-MM-DD HH24:MI "UTC"') AS "Housemate report";

WITH since AS (SELECT now() - interval '7 days' AS at)
SELECT metric AS "Metric", total AS "Total", last_7_days AS "Last 7 days"
FROM (
  -- People
  SELECT 1 AS sort, 'Users' AS metric,
    count(*) AS total,
    count(*) FILTER (WHERE created_at >= since.at) AS last_7_days
  FROM users, since
  UNION ALL
  SELECT 2, '  with a verified email',
    count(*) FILTER (WHERE email_verified_at IS NOT NULL),
    count(*) FILTER (WHERE email_verified_at >= since.at)
  FROM users, since
  UNION ALL
  SELECT 3, '  with push notifications on',
    count(DISTINCT user_id),
    count(DISTINCT user_id) FILTER (WHERE created_at >= since.at)
  FROM push_subscriptions, since

  -- Households
  UNION ALL
  SELECT 10, 'Households',
    count(*),
    count(*) FILTER (WHERE created_at >= since.at)
  FROM households, since
  UNION ALL
  SELECT 11, '  shared (2+ members)',
    count(*) FILTER (WHERE members >= 2),
    NULL
  FROM (SELECT household_id, count(*) AS members FROM households_users GROUP BY household_id) AS sizes
  UNION ALL
  SELECT 12, '  invitations accepted',
    count(*) FILTER (WHERE accepted_at IS NOT NULL),
    count(*) FILTER (WHERE accepted_at >= since.at)
  FROM invitations, since

  -- Tasks
  UNION ALL
  SELECT 20, 'Timeline items',
    count(*) FILTER (WHERE deleted_at IS NULL),
    count(*) FILTER (WHERE deleted_at IS NULL AND created_at >= since.at)
  FROM timeline_items, since
  UNION ALL
  SELECT 21, '  done in the last 7 days',
    NULL,
    count(*) FILTER (WHERE deleted_at IS NULL AND last_completed_at >= since.at)
  FROM timeline_items, since
  UNION ALL
  SELECT 22, '  assigned to someone',
    count(*) FILTER (WHERE deleted_at IS NULL AND cardinality(assignee_ids) > 0),
    NULL
  FROM timeline_items
  UNION ALL
  SELECT 23, '  private',
    count(*) FILTER (WHERE deleted_at IS NULL AND private),
    NULL
  FROM timeline_items
  UNION ALL
  SELECT 24, '  in the recovery bin',
    count(*) FILTER (WHERE deleted_at IS NOT NULL),
    count(*) FILTER (WHERE deleted_at >= since.at)
  FROM timeline_items, since
  UNION ALL
  SELECT 25, '  reminders sent',
    NULL,
    count(*) FILTER (WHERE created_at >= since.at)
  FROM task_reminders, since

  -- Leftovers
  UNION ALL
  SELECT 30, 'Leftovers',
    count(*) FILTER (WHERE deleted_at IS NULL),
    count(*) FILTER (WHERE deleted_at IS NULL AND created_at >= since.at)
  FROM leftovers, since
) AS stats
ORDER BY sort;

-- Suggestions (Suggestions::Generator) by kind: how many were offered and how people answered.
-- "Helped" compares, for the applied ones measured so far, the 4 weeks after with the 4 before:
-- how many times things were done late, snoozed or skipped (fewer is better).
SELECT count(*) > 0 AS has_suggestions FROM suggestions \gset

\if :has_suggestions
\echo
\echo 'Suggestions by kind (all time; last 7 days in brackets)'

SELECT
  kind AS "Kind",
  count(*) FILTER (WHERE status <> 'held_back') || ' ('
    || count(*) FILTER (WHERE status <> 'held_back' AND created_at >= now() - interval '7 days') || ')' AS "Offered",
  count(*) FILTER (WHERE shown_at IS NOT NULL) AS "Seen",
  count(*) FILTER (WHERE status = 'applied') AS "Applied",
  count(*) FILTER (WHERE status = 'undone') AS "Undone",
  count(*) FILTER (WHERE status = 'dismissed') AS "Not now",
  count(*) FILTER (WHERE status = 'declined') AS "Never",
  count(*) FILTER (WHERE status = 'expired') AS "Expired",
  count(*) FILTER (WHERE status = 'pending') AS "Waiting",
  count(*) FILTER (WHERE status = 'held_back') AS "Held back",
  CASE WHEN count(outcome) FILTER (WHERE status = 'applied') = 0 THEN NULL ELSE
    sum((outcome->'before'->>'late')::int + (outcome->'before'->>'snoozes')::int + (outcome->'before'->>'skips')::int)
      FILTER (WHERE status = 'applied')
      || ' → ' ||
    sum((outcome->'after'->>'late')::int + (outcome->'after'->>'snoozes')::int + (outcome->'after'->>'skips')::int)
      FILTER (WHERE status = 'applied')
      || ' (' || count(outcome) FILTER (WHERE status = 'applied') || ' measured)'
  END AS "Helped"
FROM suggestions
GROUP BY kind
ORDER BY count(*) DESC, kind;
\endif

-- What showing suggestions does: the ones held back at random (never shown) against the ones
-- offered at the same time, once measured (Suggestions::Outcomes). Only suggestions made while
-- they were being shown (SUGGESTIONS=on) count: in shadow mode nobody sees any. "Troubles per due
-- date" is (late + snoozed + skipped) / (done + skipped), in the 4 weeks before and after; fewer
-- is better. "Still using" is the share still opening the app in the 4th week after. Offered
-- against held back is the fair comparison; applied is shown too, but the people who apply one
-- aren't a random group.
SELECT count(*) > 0 AS has_comparison FROM suggestions
WHERE status = 'held_back' AND outcome IS NOT NULL AND features->>'mode' = 'on' \gset

\if :has_comparison
\echo
\echo 'Suggestions against the comparison group (measured, made while shown)'

WITH measured AS (
  SELECT kind, status,
    (outcome->'before'->>'late')::int + (outcome->'before'->>'snoozes')::int + (outcome->'before'->>'skips')::int AS troubles_before,
    (outcome->'before'->>'completions')::int + (outcome->'before'->>'skips')::int AS due_before,
    (outcome->'after'->>'late')::int + (outcome->'after'->>'snoozes')::int + (outcome->'after'->>'skips')::int AS troubles_after,
    (outcome->'after'->>'completions')::int + (outcome->'after'->>'skips')::int AS due_after,
    (outcome->>'still_using')::boolean AS still_using
  FROM suggestions
  WHERE outcome IS NOT NULL AND features->>'mode' = 'on'
),
grouped AS (
  SELECT 'Held back' AS grp, 1 AS ord, measured.* FROM measured WHERE status = 'held_back'
  UNION ALL SELECT 'Offered', 2, measured.* FROM measured WHERE status <> 'held_back'
  UNION ALL SELECT 'Applied', 3, measured.* FROM measured WHERE status = 'applied'
)
SELECT
  kind AS "Kind",
  grp AS "Group",
  count(*) AS "Measured",
  round(sum(troubles_before)::numeric / nullif(sum(due_before), 0), 2)
    || ' → ' || round(sum(troubles_after)::numeric / nullif(sum(due_after), 0), 2) AS "Troubles per due date",
  round(100.0 * count(*) FILTER (WHERE still_using) / nullif(count(still_using), 0)) || '%' AS "Still using"
FROM grouped
GROUP BY kind, grp, ord
ORDER BY kind, ord;
\endif

-- New users with a verified email: one record each, saying how they've got started. Only
-- shown when there are any. Private tasks are counted but not named: only their owner sees them.
SELECT count(*) > 0 AS has_new_users
FROM users
WHERE created_at >= now() - interval '7 days' AND email_verified_at IS NOT NULL \gset

\if :has_new_users
\echo
\echo 'New users with a verified email (last 7 days)'
\pset expanded on

SELECT
  coalesce(u.name || ' ', '') || '<' || u.email || '>' AS "User",
  to_char(u.created_at AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS "Signed up",
  (SELECT string_agg(
      h.name || ' (' || (SELECT count(*) FROM households_users m WHERE m.household_id = h.id)
        || ' members' || CASE WHEN h.owner_id = u.id THEN ', owner' ELSE '' END || ')',
      '; ' ORDER BY h.id)
    FROM households h JOIN households_users hu ON hu.household_id = h.id
    WHERE hu.user_id = u.id) AS "Households",
  (SELECT string_agg(inviter.email || ' to ' || h.name, '; ' ORDER BY i.accepted_at)
    FROM invitations i
    JOIN users inviter ON inviter.id = i.inviter_id
    JOIN households h ON h.id = i.household_id
    WHERE i.accepted_by_id = u.id) AS "Invited by",
  (SELECT CASE WHEN count(*) = 0 THEN 'none' ELSE
      count(*) || ': '
        || coalesce(string_agg(left(t.title, 40), ', ' ORDER BY t.id) FILTER (WHERE NOT t.private), '')
        || CASE WHEN bool_or(t.private) THEN ' (+' || count(*) FILTER (WHERE t.private) || ' private)' ELSE '' END
    END
    FROM timeline_items t WHERE t.user_id = u.id AND t.deleted_at IS NULL) AS "Tasks added",
  (SELECT CASE WHEN count(*) = 0 THEN 'none' ELSE count(*) || ': ' || string_agg(left(t.title, 40), ', ' ORDER BY t.id) END
    FROM timeline_items t WHERE t.assignee_ids @> ARRAY[u.id::integer] AND t.deleted_at IS NULL) AS "Assigned to them",
  (SELECT count(*) FROM leftovers l WHERE l.user_id = u.id AND l.deleted_at IS NULL) AS "Leftovers added",
  CASE WHEN EXISTS (SELECT 1 FROM push_subscriptions p WHERE p.user_id = u.id) THEN 'on' ELSE 'off' END
    AS "Push notifications"
FROM users u
WHERE u.created_at >= now() - interval '7 days' AND u.email_verified_at IS NOT NULL
ORDER BY u.created_at;

\pset expanded off
\endif

ROLLBACK;
