//go:build payback_preview

package service

// 仅本机显式启用。预览不创建可调度账号、API Key 或虚构的逐请求日志。
const paybackPreview = true

const paybackActivitySQL = `
SELECT email, plan, status, schedulable, group_name, multiplier, requests, standard, billed, NULL::bigint AS group_id
FROM payback_preview.activity`
