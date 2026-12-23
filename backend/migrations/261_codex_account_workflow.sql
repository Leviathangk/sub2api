-- 普通事务迁移；260 的状态保护和累计事件保持生效。
CREATE SEQUENCE tokenpool_incident_id;
ALTER TABLE account_lifecycle
    ADD COLUMN incident_id BIGINT NOT NULL DEFAULT 0,
    ADD COLUMN fault_at TIMESTAMPTZ,
    ADD COLUMN fault_code TEXT NOT NULL DEFAULT '' CHECK (fault_code IN ('','401','revoked')),
    ADD COLUMN outcome TEXT NOT NULL DEFAULT '' CHECK (outcome IN ('','unknown','transient','needs_auth','missing_login','exhausted','retired','retry_requested','relisting')),
    ADD COLUMN outcome_at TIMESTAMPTZ,
    ADD COLUMN cache_pending BOOLEAN NOT NULL DEFAULT FALSE;

CREATE TABLE account_lifecycle_actions (
    id BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL,
    incident_id BIGINT NOT NULL,
    revision BIGINT NOT NULL,
    action TEXT NOT NULL CHECK (action IN ('refresh','missing_login','propose','retry','invalidate','release','undo','relist','recheck')),
    reason TEXT NOT NULL DEFAULT '',
    actor_id BIGINT,
    previous_proxy_id BIGINT,
    target_proxy_id BIGINT,
    group_ids BIGINT[] NOT NULL DEFAULT '{}',
    occurred_at TIMESTAMPTZ NOT NULL DEFAULT CLOCK_TIMESTAMP(),
    UNIQUE(account_id, revision)
);
CREATE INDEX account_lifecycle_actions_account_time ON account_lifecycle_actions(account_id, occurred_at DESC, id DESC);

-- 不把任意 401 都当作撤销；列出网关归一化文案及明确的错误码。
CREATE FUNCTION tokenpool_fault_code(msg text) RETURNS text LANGUAGE sql IMMUTABLE AS $$
    SELECT CASE WHEN msg ~* '(\m(token_revoked|token_invalidated)\M|token revoked \(401\))' THEN 'revoked'
                WHEN msg ~* '\m401\M' THEN '401' ELSE '' END
$$;

-- 260 已注册带数字 ID 的触发器。另覆盖管理员会话审计使用的路由模板，二者互斥。
CREATE OR REPLACE FUNCTION tokenpool_refresh_failed() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    target bigint;
    result text := coalesce(NEW.extra->>'recovery_outcome','unknown');
    started timestamptz := NEW.created_at;
    changed account_lifecycle%ROWTYPE;
BEGIN
    SELECT id INTO target FROM accounts WHERE type='oauth' AND id::text = CASE
        WHEN NEW.path='/api/v1/admin/accounts/:id/refresh' THEN NEW.extra#>>'{params,id}'
        ELSE split_part(NEW.path,'/',6) END;
    IF target IS NULL THEN RETURN NEW; END IF;
    IF NEW.extra->>'recovery_started_ms' ~ '^[0-9]{13}$' THEN
        started := to_timestamp((NEW.extra->>'recovery_started_ms')::bigint / 1000.0);
    END IF;
    INSERT INTO account_lifecycle_events(account_id,kind,occurred_at,source_key)
        VALUES(target,'refresh_502',started,'audit:'||NEW.id) ON CONFLICT DO NOTHING;
    IF NOT FOUND THEN RETURN NEW; END IF;
    IF result NOT IN ('transient','needs_auth','exhausted') THEN result := 'unknown'; END IF;
    -- 迟到的审计不重开已结束的轮次，不覆盖后续人工处置。
    UPDATE account_lifecycle l SET outcome=result, outcome_at=NEW.created_at, revision=revision+1
    WHERE account_id=target AND invalidated_at IS NULL AND fault_at<=started
      AND (outcome_at IS NULL OR outcome_at<=started) AND outcome NOT IN ('retired','exhausted','missing_login','relisting')
      AND EXISTS (SELECT 1 FROM accounts a WHERE a.id=target AND a.status='error' AND NOT a.schedulable AND a.deleted_at IS NULL)
    RETURNING * INTO changed;
    IF FOUND THEN
        INSERT INTO account_lifecycle_actions(account_id,incident_id,revision,action,reason,occurred_at)
        VALUES(target,changed.incident_id,changed.revision,'refresh',result,NEW.created_at);
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER tokenpool_refresh_502_session AFTER INSERT ON audit_logs FOR EACH ROW
WHEN (NEW.method='POST' AND NEW.status_code=502 AND NEW.path='/api/v1/admin/accounts/:id/refresh')
EXECUTE FUNCTION tokenpool_refresh_failed();

-- 同一次停调的多条 401 共用轮次。恢复由 260 记一次；重上架不冒充故障恢复。
CREATE FUNCTION tokenpool_workflow_transition() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    prior account_lifecycle%ROWTYPE;
    fault text := tokenpool_fault_code(NEW.error_message);
BEGIN
    SELECT * INTO prior FROM account_lifecycle WHERE account_id=NEW.id FOR UPDATE;
    IF prior.invalidated_at IS NOT NULL OR prior.outcome='relisting' THEN
        IF NEW.schedulable OR NEW.status <> 'disabled' OR (NEW.proxy_id IS NOT NULL AND NEW.proxy_id IS DISTINCT FROM OLD.proxy_id) THEN
            RAISE EXCEPTION 'Relist through account payback first' USING ERRCODE='23514';
        END IF;
        RETURN NEW;
    END IF;
    IF prior.outcome IN ('retired','exhausted') AND (NEW.schedulable OR NEW.status='active') THEN
        RAISE EXCEPTION 'Resolve pending offboarding first' USING ERRCODE='23514';
    END IF;
    IF NEW.status='active' AND NEW.schedulable AND prior.incident_id>0 THEN
        UPDATE account_lifecycle SET incident_id=0,fault_code='',fault_at=NULL,outcome='',outcome_at=NULL,revision=revision+1
        WHERE account_id=NEW.id;
    ELSIF NEW.status='error' AND NOT NEW.schedulable AND fault<>'' THEN
        IF coalesce(prior.incident_id,0)=0 THEN
            INSERT INTO account_lifecycle(account_id,incident_id,fault_at,fault_code,revision,recovery_pending)
            VALUES(NEW.id,nextval('tokenpool_incident_id'),clock_timestamp(),fault,1,true)
            ON CONFLICT(account_id) DO UPDATE SET incident_id=excluded.incident_id,fault_at=excluded.fault_at,
                fault_code=excluded.fault_code,revision=account_lifecycle.revision+1,recovery_pending=true,outcome='',outcome_at=NULL;
        ELSIF prior.fault_code='401' AND fault='revoked' THEN
            UPDATE account_lifecycle SET fault_code=fault,revision=revision+1 WHERE account_id=NEW.id;
        END IF;
    END IF;
    RETURN NEW;
END;
$$;
CREATE TRIGGER tokenpool_workflow_change AFTER UPDATE OF status,schedulable,error_message,proxy_id ON accounts FOR EACH ROW
WHEN (NEW.platform='openai' AND NEW.type='oauth' AND NEW.parent_account_id IS NULL AND NEW.deleted_at IS NULL AND
      (NEW.status IS DISTINCT FROM OLD.status OR NEW.schedulable IS DISTINCT FROM OLD.schedulable OR
       NEW.error_message IS DISTINCT FROM OLD.error_message OR NEW.proxy_id IS DISTINCT FROM OLD.proxy_id))
EXECUTE FUNCTION tokenpool_workflow_transition();

-- 旧记录可能早于恢复事件采集，仅使用最近可证实的一次 401；没有明确起点时不猜刷新次数。
WITH faults AS (
    SELECT a.id,tokenpool_fault_code(a.error_message) AS fault,c.closed_at,
           (SELECT max(e.occurred_at) FROM account_lifecycle_events e WHERE e.account_id=a.id AND e.kind='401'
            AND e.occurred_at>c.closed_at) AS since
    FROM accounts a CROSS JOIN LATERAL (
        SELECT coalesce(max(r.occurred_at),'-infinity') AS closed_at FROM account_lifecycle_events r
        WHERE r.account_id=a.id AND r.kind IN ('recovery','invalidate','undo')
    ) c WHERE a.deleted_at IS NULL AND a.platform='openai' AND a.type='oauth' AND a.parent_account_id IS NULL
      AND a.status='error' AND NOT a.schedulable AND tokenpool_fault_code(a.error_message)<>''
)
INSERT INTO account_lifecycle(account_id,incident_id,fault_at,fault_code,outcome,recovery_pending,revision)
SELECT id,nextval('tokenpool_incident_id'),since,fault,
    -- 同次停调后续 401 不能抹掉此前的刷新失败；证据不全时转人工。
    CASE WHEN since IS NULL OR EXISTS(SELECT 1 FROM account_lifecycle_events e WHERE e.account_id=f.id
        AND e.kind='refresh_502' AND e.occurred_at>f.closed_at) THEN 'unknown' ELSE '' END,true,1 FROM faults f
ON CONFLICT(account_id) DO UPDATE SET incident_id=excluded.incident_id,fault_at=excluded.fault_at,
    fault_code=excluded.fault_code,outcome=excluded.outcome,recovery_pending=true,revision=account_lifecycle.revision+1
WHERE account_lifecycle.invalidated_at IS NULL AND account_lifecycle.incident_id=0;

CREATE VIEW tokenpool_account_workflow AS
SELECT a.id AS account_id, a.proxy_id, coalesce(l.revision,0) AS revision,coalesce(l.incident_id,0) AS incident_id,
       coalesce(l.fault_code,'') AS fault_code,l.fault_at,coalesce(l.outcome,'') AS outcome,l.outcome_at,
       coalesce(l.cache_pending,false) AS cache_pending,
       EXISTS(SELECT 1 FROM accounts child WHERE child.parent_account_id=a.id AND child.deleted_at IS NULL) AS has_shadows,
       CASE WHEN l.invalidated_at IS NOT NULL THEN 'offboarded'
            WHEN l.outcome='relisting' THEN 'relisting'
            WHEN a.status='active' AND a.schedulable THEN 'active'
            WHEN l.outcome IN ('retired','exhausted') AND NOT a.schedulable THEN 'pending'
            WHEN l.incident_id>0 AND l.outcome IN ('needs_auth','unknown','missing_login') THEN 'manual'
            WHEN l.incident_id>0 AND l.outcome IN ('transient','retry_requested') THEN 'retry'
            WHEN l.incident_id>0 AND a.status='error' AND NOT a.schedulable THEN 'recovering'
            ELSE 'paused' END AS handling,
       r.round_502_count,r.last_refresh_at,groups_now.group_ids,
       md5(jsonb_build_array(a.id, a.proxy_id,a.proxy_fallback_origin_id,extract(epoch FROM p.updated_at),groups_now.group_ids,
           a.status,a.schedulable,coalesce(l.revision,0),coalesce(l.incident_id,0),a.concurrency,a.priority,
           coalesce(a.credentials->>'plan_type',''),extract(epoch FROM a.expires_at))::text) AS binding_version
FROM accounts a LEFT JOIN account_lifecycle l ON l.account_id=a.id
LEFT JOIN proxies p ON p.id=a.proxy_id
CROSS JOIN LATERAL (SELECT ARRAY(SELECT ag.group_id FROM account_groups ag WHERE ag.account_id=a.id ORDER BY ag.group_id) AS group_ids) groups_now
LEFT JOIN LATERAL (SELECT count(*) AS round_502_count,max(e.occurred_at) AS last_refresh_at
    FROM account_lifecycle_events e WHERE e.account_id=a.id AND e.kind='refresh_502' AND e.occurred_at>=l.fault_at
    AND (l.invalidated_at IS NULL OR e.occurred_at<=l.invalidated_at)) r ON true
WHERE a.platform='openai' AND a.type='oauth' AND a.parent_account_id IS NULL AND a.deleted_at IS NULL;
