-- 逐账号成本记录补充账号类型（正式迁移为 backend/migrations/257_account_cost_ledger_account_type.sql）。
ALTER TABLE account_cost_ledger
    ADD COLUMN IF NOT EXISTS account_type VARCHAR(64);

COMMENT ON COLUMN account_cost_ledger.account_type IS '账号平台类型，如 openai、anthropic、gemini；当前默认使用 openai';

CREATE INDEX IF NOT EXISTS idx_account_cost_ledger_account_type
    ON account_cost_ledger (account_type);
