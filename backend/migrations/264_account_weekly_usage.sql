-- 周实际用量台账：7d 周满时按 usage_logs 结算该周实际跑出的额度（非官方价上限、非 0.3x 实扣）。
CREATE TABLE IF NOT EXISTS account_weekly_usage (
    id BIGSERIAL PRIMARY KEY,
    account_id BIGINT NOT NULL,
    platform TEXT NOT NULL DEFAULT '',
    plan_type TEXT NOT NULL DEFAULT '',
    account_name TEXT NOT NULL DEFAULT '',
    week_start TIMESTAMPTZ NOT NULL,
    week_end TIMESTAMPTZ NOT NULL,
    usage_amount NUMERIC(18,6) NOT NULL DEFAULT 0,
    requests BIGINT NOT NULL DEFAULT 0,
    source TEXT NOT NULL DEFAULT 'codex_7d_full',
    created_at TIMESTAMPTZ NOT NULL DEFAULT CLOCK_TIMESTAMP(),
    UNIQUE (account_id, week_start)
);
CREATE INDEX IF NOT EXISTS account_weekly_usage_week_end ON account_weekly_usage(week_end DESC, account_id);
