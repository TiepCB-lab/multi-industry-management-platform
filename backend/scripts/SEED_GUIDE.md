# Demo data setup

The manually executed [demo seed script](seed_reporting_demo.sql) provides sample businesses for restaurants, billiards, and karaoke, together with accounts, staff profiles, floor plans, and reporting data.

> Use this script only with a disposable local test/demo database. It creates demo accounts with shared, publicly known credentials. Do not use it in production or with real business data. The script checks the database name and refuses to seed twice, but those guards do not replace verifying the target yourself.

## Prerequisites

1. Start PostgreSQL and create a dedicated database whose name ends in `_demo` or `_test`.
2. Point a backend instance to that database and allow Flyway to apply the current migrations before running the seed script. Verify that the backend is using the intended database.
3. Run the commands from the repository root. The examples below assume a database named `mimp_demo` and the default local Compose container/user; substitute the actual local values where necessary.

The following command creates a new demo database. It fails if the database already exists; do not drop or recreate an existing database without verifying its contents.

```powershell
docker exec mimp_postgres psql -U postgres -c "CREATE DATABASE mimp_demo;"
```

After applying the migrations to **that database**, load the sample data:

```powershell
Get-Content -Raw backend\scripts\seed_reporting_demo.sql | docker exec -i mimp_postgres psql -v ON_ERROR_STOP=1 -U postgres -d mimp_demo
```

Alternatively, from a shell with PostgreSQL client tools and a connection URL for the dedicated demo database:

```bash
psql -v ON_ERROR_STOP=1 -d "$MIMP_DEMO_DATABASE_URL" -f backend/scripts/seed_reporting_demo.sql
```

The seed includes demo System Admin, owner, manager, and cashier accounts, including `sysadmin`, `fnbowner`, `fnbmanager`, `fnbcashier`, `biaowner`, `biamanager`, `biacashier`, `karaokeowner`, `karaokemanager`, and `karaokecashier`. An existing account may retain its prior password if the seed does not replace it. See the seed script for fixture credentials and verify the target environment before signing in. All names, credentials, and transactions are for testing only.

If the script reports that demo data already exists, do not rerun it against that database. Create a separate disposable database and apply migrations before trying again. The script supports an explicit local-only `mimp_db` opt-in; prefer an isolated database instead. Never disable a guard or alter an applied migration merely to make seeding succeed.
