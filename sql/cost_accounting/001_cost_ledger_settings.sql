-- 成本核算台账全局设置（单例表，PostgreSQL 15+）
CREATE TABLE IF NOT EXISTS cost_ledger_settings (
    id                     SMALLINT PRIMARY KEY DEFAULT 1,
    fx_cny_per_usd         NUMERIC(12, 6) NOT NULL DEFAULT 6.735,
    runtime_hours_override NUMERIC(10, 2),
    created_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at             TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_by_user_id     BIGINT REFERENCES users(id) ON DELETE SET NULL,
    CONSTRAINT chk_cost_ledger_settings_singleton
        CHECK (id = 1),
    CONSTRAINT chk_cost_ledger_settings_fx_positive
        CHECK (fx_cny_per_usd > 0),
    CONSTRAINT chk_cost_ledger_settings_runtime_positive
        CHECK (runtime_hours_override IS NULL OR runtime_hours_override > 0)
);

COMMENT ON TABLE cost_ledger_settings IS '成本核算台账全局设置表（单例）';
COMMENT ON COLUMN cost_ledger_settings.id IS '单例主键，固定为 1';
COMMENT ON COLUMN cost_ledger_settings.fx_cny_per_usd IS '人民币兑美元汇率，默认 6.735';
COMMENT ON COLUMN cost_ledger_settings.runtime_hours_override IS '人工指定的运行时长（小时），为空时按账号创建时间自动推算';
COMMENT ON COLUMN cost_ledger_settings.created_at IS '创建时间';
COMMENT ON COLUMN cost_ledger_settings.updated_at IS '最后更新时间';
COMMENT ON COLUMN cost_ledger_settings.updated_by_user_id IS '最后修改人用户 ID';
