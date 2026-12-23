-- 逐账号成本流水表审阅版：正式迁移为 backend/migrations/256_account_cost_ledger.sql。
CREATE TABLE IF NOT EXISTS account_cost_ledger (
    id                       BIGSERIAL PRIMARY KEY,
    account_email            VARCHAR(320) NOT NULL,
    purchase_price_cny       DECIMAL(20, 4),
    purchased_at             TIMESTAMPTZ NOT NULL,
    expires_at               TIMESTAMPTZ,
    plan_type                VARCHAR(32),
    group_name_snapshot      VARCHAR(160),
    rate_multiplier_snapshot DECIMAL(10, 4),
    account_type              VARCHAR(64),
    notes                    TEXT,
    created_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at               TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    CONSTRAINT account_cost_ledger_email_not_blank CHECK (btrim(account_email) <> ''),
    CONSTRAINT account_cost_ledger_price_non_negative CHECK (
        purchase_price_cny IS NULL OR purchase_price_cny >= 0
    ),
    CONSTRAINT account_cost_ledger_rate_positive CHECK (
        rate_multiplier_snapshot IS NULL OR rate_multiplier_snapshot > 0
    )
);

COMMENT ON TABLE account_cost_ledger IS '逐账号买入/续费成本流水，以账号邮箱作为业务标识，不依赖本地账号 ID';
COMMENT ON COLUMN account_cost_ledger.account_email IS '线上账号邮箱，统一转小写后保存';
COMMENT ON COLUMN account_cost_ledger.purchase_price_cny IS '本次买入或续费价格（人民币）；暂未提供价格时允许为空';
COMMENT ON COLUMN account_cost_ledger.purchased_at IS '本次购入或续费时间';
COMMENT ON COLUMN account_cost_ledger.expires_at IS '本次套餐到期时间';
COMMENT ON COLUMN account_cost_ledger.group_name_snapshot IS '购入时分组名称快照，不替代真实用量记录中的分组';
COMMENT ON COLUMN account_cost_ledger.account_type IS '账号平台类型，如 openai、anthropic、gemini；当前默认使用 openai';

CREATE INDEX IF NOT EXISTS idx_account_cost_ledger_email
    ON account_cost_ledger (account_email);
CREATE INDEX IF NOT EXISTS idx_account_cost_ledger_purchased_at
    ON account_cost_ledger (purchased_at DESC, id DESC);
CREATE INDEX IF NOT EXISTS idx_account_cost_ledger_expires_at
    ON account_cost_ledger (expires_at)
    WHERE expires_at IS NOT NULL;
