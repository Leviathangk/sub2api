-- 账号生命周期独立于采购流水。只存事件和人工无效标记，不存凭据、请求体或上游原文。
CREATE TABLE account_lifecycle (
    account_id BIGINT PRIMARY KEY,
    invalidated_at TIMESTAMPTZ,
    invalid_reason TEXT,
    recovery_pending BOOLEAN NOT NULL DEFAULT FALSE,
    revision BIGINT NOT NULL DEFAULT 0,
    CHECK ((invalidated_at IS NULL) = (invalid_reason IS NULL))
);
CREATE TABLE account_lifecycle_events (
    id BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL,
    kind TEXT NOT NULL CHECK (kind IN ('401','refresh_502','cyber','recovery','invalidate','undo')),
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    source_key TEXT,
    actor_id BIGINT,
    reason TEXT,
    UNIQUE (account_id, kind, source_key)
);
CREATE INDEX idx_account_lifecycle_events_account_time ON account_lifecycle_events(account_id, occurred_at DESC, id DESC);
-- 先装触发器再回填，写入与原日志同事务；GET 不再扫描原始日志或写库。
CREATE FUNCTION tokenpool_refresh_failed() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO account_lifecycle_events(account_id,kind,occurred_at,source_key)
    SELECT id,'refresh_502',NEW.created_at,'audit:'||NEW.id FROM accounts
    WHERE id::text=split_part(NEW.path,'/',6) AND type='oauth'
    ON CONFLICT DO NOTHING;
    RETURN NEW;
END;
$$;
CREATE TRIGGER tokenpool_refresh_502 AFTER INSERT ON audit_logs FOR EACH ROW
WHEN (NEW.method='POST' AND NEW.status_code=502 AND NEW.path ~ '^/api/v1/admin/accounts/[0-9]+/refresh$')
EXECUTE FUNCTION tokenpool_refresh_failed();

CREATE FUNCTION tokenpool_cyber_hit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    INSERT INTO account_lifecycle_events(account_id,kind,occurred_at,source_key)
    VALUES(NEW.account_id,'cyber',NEW.created_at,'ops:'||NEW.id) ON CONFLICT DO NOTHING;
    RETURN NEW;
END;
$$;
CREATE TRIGGER tokenpool_cyber AFTER INSERT ON ops_error_logs FOR EACH ROW
WHEN (NEW.error_type='cyber_policy' AND NEW.account_id>0) EXECUTE FUNCTION tokenpool_cyber_hit();

-- 覆盖单号、批量及并发更新。只在状态实际变更时检查，不影响普通账号资料编辑。
CREATE FUNCTION tokenpool_account_state() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    IF EXISTS (SELECT 1 FROM account_lifecycle WHERE account_id=NEW.id AND invalidated_at IS NOT NULL) THEN
        IF NEW.status <> 'disabled' OR NEW.schedulable THEN
            RAISE EXCEPTION 'Account invalidated: undo in account payback before enabling' USING ERRCODE='23514';
        END IF;
    ELSIF NEW.status='error' THEN
        INSERT INTO account_lifecycle(account_id,recovery_pending) VALUES(NEW.id,TRUE)
        ON CONFLICT(account_id) DO UPDATE SET recovery_pending=TRUE;
    ELSIF NEW.status='active' AND NEW.schedulable AND NEW.deleted_at IS NULL THEN
        UPDATE account_lifecycle SET recovery_pending=FALSE WHERE account_id=NEW.id AND recovery_pending;
        IF FOUND THEN
            INSERT INTO account_lifecycle_events(account_id,kind) VALUES(NEW.id,'recovery');
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER tokenpool_account_state_changed AFTER UPDATE OF status,schedulable ON accounts FOR EACH ROW
WHEN (OLD.status IS DISTINCT FROM NEW.status OR OLD.schedulable IS DISTINCT FROM NEW.schedulable)
EXECUTE FUNCTION tokenpool_account_state();

-- 已有错误账号先登记为待恢复。401 只在此处从历史禁用日志回填，后续由网关记一次。
INSERT INTO account_lifecycle(account_id,recovery_pending)
SELECT id,TRUE FROM accounts WHERE deleted_at IS NULL AND status='error'
ON CONFLICT(account_id) DO NOTHING;
INSERT INTO account_lifecycle_events(account_id,kind,occurred_at,source_key)
SELECT a.id,'refresh_502',l.created_at,'audit:'||l.id FROM audit_logs l JOIN accounts a ON a.id::text=split_part(l.path,'/',6) AND a.type='oauth'
WHERE l.method='POST' AND l.status_code=502 AND l.path ~ '^/api/v1/admin/accounts/[0-9]+/refresh$'
ON CONFLICT DO NOTHING;
INSERT INTO account_lifecycle_events(account_id,kind,occurred_at,source_key)
SELECT account_id,'cyber',created_at,'ops:'||id FROM ops_error_logs
WHERE error_type='cyber_policy' AND account_id>0
ON CONFLICT DO NOTHING;
INSERT INTO account_lifecycle_events(account_id,kind,occurred_at,source_key)
SELECT account_id,'401',created_at,'system:'||id FROM ops_system_logs
WHERE account_id>0 AND message LIKE '%account_disabled_auth_error%'
  AND concat(message,extra->>'error') ~* '(\m401\M|token revoked)'
ON CONFLICT DO NOTHING;
