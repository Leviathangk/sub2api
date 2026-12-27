-- 代理（IP）维度的 401 / cyber 累计次数：事件落库时自动 +1。
-- 与 account_lifecycle_events 同事务；ON CONFLICT DO NOTHING 忽略的重复事件不会触发计数。
ALTER TABLE proxies
  ADD COLUMN IF NOT EXISTS auth_401_count BIGINT NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS cyber_count BIGINT NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION tokenpool_proxy_event_counter() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_proxy_id BIGINT;
BEGIN
    IF NEW.kind NOT IN ('401', 'cyber') THEN
        RETURN NEW;
    END IF;
    SELECT proxy_id INTO v_proxy_id FROM accounts WHERE id = NEW.account_id;
    IF v_proxy_id IS NULL THEN
        RETURN NEW;
    END IF;
    IF NEW.kind = '401' THEN
        UPDATE proxies SET auth_401_count = auth_401_count + 1
        WHERE id = v_proxy_id AND deleted_at IS NULL;
    ELSE
        UPDATE proxies SET cyber_count = cyber_count + 1
        WHERE id = v_proxy_id AND deleted_at IS NULL;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tokenpool_proxy_event_counter ON account_lifecycle_events;
CREATE TRIGGER tokenpool_proxy_event_counter
AFTER INSERT ON account_lifecycle_events FOR EACH ROW
EXECUTE FUNCTION tokenpool_proxy_event_counter();

-- 历史回填：按账号当前绑定代理归属；已解绑/下架账号无代理可归，不计。
WITH counts AS (
    SELECT a.proxy_id,
           count(*) FILTER (WHERE e.kind = '401') AS auth_401,
           count(*) FILTER (WHERE e.kind = 'cyber') AS cyber
    FROM account_lifecycle_events e
    JOIN accounts a ON a.id = e.account_id AND a.proxy_id IS NOT NULL
    WHERE e.kind IN ('401', 'cyber')
    GROUP BY a.proxy_id
)
UPDATE proxies p
SET auth_401_count = p.auth_401_count + coalesce(c.auth_401, 0),
    cyber_count = p.cyber_count + coalesce(c.cyber, 0)
FROM counts c
WHERE p.id = c.proxy_id AND p.deleted_at IS NULL;
