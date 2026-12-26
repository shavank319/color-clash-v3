# V300 migration (SQLite)
Executed automatically and idempotently in server/community.js:
```sql
CREATE TABLE IF NOT EXISTS collection_equipped (
  handle TEXT,
  kind TEXT,
  item TEXT,
  PRIMARY KEY(handle,kind)
);
```
Existing users, login keys, progression, records, preferences, inventory and classic equipped table are retained. New collection purchases reuse existing inventory and coins in transactions. Account export and deletion include new equipped rows. No data is imported into the production service by this ZIP.
Before upgrading, back up existing database and score files with the existing scripts, verify restore, and stage against a copy. Keep the persistent storage paths and secrets unchanged. Rollback to earlier app leaves the new table intact; do not delete it if preserving new cosmetics.
