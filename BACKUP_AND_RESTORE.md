# InventIQ 2.0 — Backup & Restore Strategy (`BACKUP_AND_RESTORE.md`)

## 1. Atlas Free-Tier Backup Reality
MongoDB Atlas **M0 Free** clusters do **not** include automated Continuous Cloud Backups. Logical backups must be scheduled externally using MongoDB Database Tools (`mongodump` / `mongorestore`) or verified BSON/EJSON archives.

## 2. Backup Policy
- **Frequency:** Daily automated `mongodump --gzip --archive=...` scheduled off-peak (e.g., 02:00 IST).
- **Retention & Storage:** 30 daily archives encrypted at rest in private offline/cloud storage outside Git repositories and web roots.
- **Targets:** RPO <= 24 hours; RTO <= 1 hour.

## 3. Windows PowerShell Backup & Restore Drill
```powershell
# Backup (using temporary read-only/backup credentials outside Git)
$stamp = Get-Date -Format "yyyyMMdd_HHmmss"
$backupDir = Join-Path $env:LOCALAPPDATA "InventIQ\backups"
New-Item -ItemType Directory -Force -Path $backupDir | Out-Null
mongodump --uri="$env:MONGODB_URI" --db=inventiq --archive="$backupDir\inventiq_backup_$stamp.gz" --gzip

# Restore drill ONLY to an isolated local/staging database (NEVER overwrite production unapproved)
mongorestore --uri="mongodb://127.0.0.1:27019/inventiq_restore_drill?replicaSet=rs0" --archive="$backupDir\inventiq_backup_$stamp.gz" --gzip --nsFrom="inventiq.*" --nsTo="inventiq_restore_drill.*"
```
After any restore drill, run `node server/src/scripts/initProductionDb.js --dry-run` against the restored DB and verify collection counts and inventory ledger sums before cutover.
