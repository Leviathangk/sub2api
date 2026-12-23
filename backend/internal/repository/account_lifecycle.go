package repository

import "context"

func (r *accountRepository) RecordAccount401(ctx context.Context, id int64, source string) error {
	_, err := r.sql.ExecContext(ctx, `INSERT INTO account_lifecycle_events(account_id,kind,source_key)
        VALUES($1,'401',NULLIF($2,'')) ON CONFLICT DO NOTHING`, id, source)
	return err
}
