-- 修正 265 历史回填：按事件发生当时的代理归属，而非账号当前绑定。
-- 账号下架解绑后 accounts.proxy_id 会清空，导致 265 历史事件归属丢失。
-- 用 account_lifecycle_actions 的换绑/解绑时间回溯；解绑后的事件不再归属旧代理。
-- 此后新事件仍由 265 触发器实时累加；本迁移只重算两列，可重复执行。
DROP TABLE IF EXISTS pg_temp.proxy_event_attribution;
CREATE TEMP TABLE proxy_event_attribution ON COMMIT DROP AS
WITH hints AS (
    SELECT account_id, count(*) AS proxy_count, min(proxy_id) AS only_proxy_id
    FROM (
        SELECT account_id, previous_proxy_id AS proxy_id
        FROM account_lifecycle_actions WHERE previous_proxy_id IS NOT NULL
        UNION ALL
        SELECT account_id, target_proxy_id AS proxy_id
        FROM account_lifecycle_actions WHERE target_proxy_id IS NOT NULL
    ) s
    GROUP BY account_id
),
resolved AS (
    SELECT e.id, e.kind,
           CASE
             -- 事件前有动作：绑定/换绑取 target，纯解绑后不归属旧代理
             WHEN recent.occurred_at IS NOT NULL THEN recent.proxy_id
             -- 无动作且账号历史上只关联过一个代理：覆盖 261 之前无动作记录的历史
             WHEN hints.proxy_count = 1 THEN hints.only_proxy_id
             WHEN earliest.proxy_id IS NOT NULL THEN earliest.proxy_id
             ELSE a.proxy_id
           END AS proxy_id
    FROM account_lifecycle_events e
    JOIN accounts a ON a.id = e.account_id
    LEFT JOIN hints ON hints.account_id = e.account_id
    LEFT JOIN LATERAL (
        SELECT x.target_proxy_id AS proxy_id, x.occurred_at
        FROM account_lifecycle_actions x
        WHERE x.account_id = e.account_id
          AND (x.previous_proxy_id IS NOT NULL OR x.target_proxy_id IS NOT NULL)
          AND x.occurred_at <= e.occurred_at
        ORDER BY x.occurred_at DESC, x.id DESC LIMIT 1
    ) recent ON TRUE
    LEFT JOIN LATERAL (
        SELECT x.previous_proxy_id AS proxy_id
        FROM account_lifecycle_actions x
        WHERE x.account_id = e.account_id AND x.previous_proxy_id IS NOT NULL
        ORDER BY x.occurred_at ASC, x.id ASC LIMIT 1
    ) earliest ON TRUE
    WHERE e.kind IN ('401', 'cyber')
),
counts AS (
    SELECT proxy_id,
           count(*) FILTER (WHERE kind = '401') AS auth_401,
           count(*) FILTER (WHERE kind = 'cyber') AS cyber
    FROM resolved WHERE proxy_id IS NOT NULL
    GROUP BY proxy_id
)
SELECT p.id AS proxy_id,
       coalesce(c.auth_401, 0)::BIGINT AS auth_401_count,
       coalesce(c.cyber, 0)::BIGINT AS cyber_count
FROM proxies p
LEFT JOIN counts c ON c.proxy_id = p.id;

UPDATE proxies p
SET auth_401_count = t.auth_401_count,
    cyber_count = t.cyber_count
FROM proxy_event_attribution t
WHERE p.id = t.proxy_id;
