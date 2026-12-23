-- 删除逐账号成本流水中重复的来源字段（正式迁移为 backend/migrations/258_account_cost_ledger_drop_source.sql）。
ALTER TABLE account_cost_ledger
    DROP COLUMN IF EXISTS source;
