# Operations and deployment notes

These notes describe the current repository; they are not a production deployment certification. Review environment configuration, access controls, backups, monitoring, and recovery procedures for the intended deployment before use.

## Environments and demo data

Keep production, development, and test databases separate. The [demo seed](../backend/scripts/SEED_GUIDE.md) is intended only for disposable local databases and contains publicly known credentials. Legacy migration V6 also introduces demo accounts. Production must not permit default demo credentials or default JWT secrets; verify the application's production safeguards and resolve any startup blocker before exposing the service. Do not delete existing tenants or business data as a shortcut.

Do not commit passwords, tokens, password hashes, database dumps, or secret files. Supply deployment secrets through an appropriate secret manager or controlled runtime environment, and restrict access to backups and application logs.

## Initial system administrator

The first system administrator is provisioned through an operator-initiated bootstrap process, not a public registration endpoint. Configure `MIMP_BOOTSTRAP_ENABLED`, `MIMP_BOOTSTRAP_USERNAME`, `MIMP_BOOTSTRAP_FULL_NAME`, and `MIMP_BOOTSTRAP_PASSWORD_FILE` for an authorized, one-off application run; the password is read from the protected file. Use `SPRING_MAIN_WEB_APPLICATION_TYPE=none` for that run and supply the normal database and production configuration. Disable bootstrap afterwards, protect and remove the password file according to local policy, and change the initial password after signing in. Verify the exact configuration and startup output for the deployed version before running this process.

## Flyway validation and existing databases

Migrations are versioned and applied by Flyway. Do not edit an already-applied migration to fix a checksum mismatch. Investigate the migration history, take a verified backup, and test a recovery procedure on an independent copy before changing an existing database. Flyway `repair` changes migration history and must not be used blindly. The local Compose configuration and CI may use different validation settings; inspect the active configuration rather than assuming they match.

## Reporting data

The operational dashboard reads transactional data, while historical reports use the analytics data mart. Reporting data depends on the ETL process and its last successful batch, so the two views can differ in freshness. Check the batch status and reconcile against an isolated database when diagnosing discrepancies; do not assume a chart refresh runs ETL.

## Backups and recovery

Choose and test a backup and restore procedure appropriate for the deployment, including PostgreSQL data and required configuration. Store backups separately with restricted access, and regularly restore them into an isolated environment. A backup file alone does not prove that recovery will work.
