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
    source_key TEXT NOT NULL DEFAULT '',
    actor_id BIGINT,
    reason TEXT,
    UNIQUE (account_id, kind, source_key)
);
CREATE INDEX idx_account_lifecycle_events_account_time ON account_lifecycle_events(account_id, occurred_at DESC, id DESC);
-- 已有错误账号只建立待恢复状态；历史异常次数仅由应用层按现有日志回填，未知不猜。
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
WHERE account_id>0 AND (message LIKE '%account_disabled_auth_error%' OR concat(message,extra::text) ~* '(\m401\M|token revoked)')
ON CONFLICT DO NOTHING;
