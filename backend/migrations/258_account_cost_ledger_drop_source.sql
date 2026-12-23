-- 删除逐账号成本流水中重复的来源字段，统一使用 notes 作为备注。
ALTER TABLE account_cost_ledger
    DROP COLUMN IF EXISTS source;
