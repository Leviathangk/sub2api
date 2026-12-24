-- 只合并待办视图，不更新原生账号、轮次、绑定、历史或调度。保留 outcome 供恢复判断。
-- 清错后还没开启调度的旧待办不再可选；保持 261 的列顺序、类型与绑定版本。
CREATE OR REPLACE VIEW tokenpool_account_workflow AS
SELECT a.id AS account_id, a.proxy_id, coalesce(l.revision,0) AS revision,coalesce(l.incident_id,0) AS incident_id,
       coalesce(l.fault_code,'') AS fault_code,l.fault_at,coalesce(l.outcome,'') AS outcome,l.outcome_at,
       coalesce(l.cache_pending,false) AS cache_pending,
       EXISTS(SELECT 1 FROM accounts child WHERE child.parent_account_id=a.id AND child.deleted_at IS NULL) AS has_shadows,
       CASE WHEN l.invalidated_at IS NOT NULL THEN 'offboarded'
            WHEN l.outcome='relisting' THEN 'relisting'
            WHEN a.status='active' AND a.schedulable THEN 'active'
            WHEN l.outcome IN ('retired','exhausted') AND NOT a.schedulable THEN 'pending'
            WHEN l.incident_id>0 AND l.outcome IN ('needs_auth','unknown','missing_login')
                 AND a.status='error' AND NOT a.schedulable THEN 'pending'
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
