# Testing and continuous integration

MIMP's [CI workflow](../.github/workflows/ci.yml) runs independent backend, frontend, and data-platform jobs for pushes, pull requests, and manual runs. Check the specific GitHub Actions run and its artifacts for current results; a successful build is not a substitute for acceptance testing.

## Backend

CI uses Java 25, Maven, and a dedicated PostgreSQL 16 service. It runs `mvn clean verify` with Flyway validation enabled, checks that migrations succeeded, and verifies that PostgreSQL integration tests were not silently skipped. The `dashboardMatchesMartAfterRealBatch` case is an intentional exception: it requires a separate real ETL run. Surefire reports and the packaged JAR are uploaded as artifacts.

For local integration testing, start an **independent** PostgreSQL test database and configure both the test connection and Spring datasource to point to it. Never point these commands at a database containing data you want to keep. For example, on PowerShell with Docker:

```powershell
docker run -d --rm --name mimp-ci-postgres -e POSTGRES_DB=mimp_test -e POSTGRES_USER=mimp_test -e POSTGRES_PASSWORD=mimp_test -p 127.0.0.1:55439:5432 postgres:16
docker exec mimp-ci-postgres pg_isready -U mimp_test -d mimp_test
$env:MIMP_TEST_POSTGRES_URL = 'jdbc:postgresql://127.0.0.1:55439/mimp_test'
$env:MIMP_TEST_POSTGRES_USER = 'mimp_test'
$env:MIMP_TEST_POSTGRES_PASSWORD = 'mimp_test'
$env:SPRING_DATASOURCE_URL = $env:MIMP_TEST_POSTGRES_URL
$env:SPRING_DATASOURCE_USERNAME = 'mimp_test'
$env:SPRING_DATASOURCE_PASSWORD = 'mimp_test'
$env:SPRING_FLYWAY_ENABLED = 'true'
$env:MIMP_TEST_FLYWAY_LOCATIONS = 'classpath:db/migration'
$env:SPRING_DATASOURCE_HIKARI_MAXIMUM_POOL_SIZE = '5'
$env:SPRING_DATASOURCE_HIKARI_MINIMUM_IDLE = '0'
$env:JAVA_TOOL_OPTIONS = '-Duser.timezone=UTC'
Set-Location backend
mvn --batch-mode --no-transfer-progress '-Dspring.flyway.validate-on-migrate=true' clean verify
Set-Location ..
docker stop mimp-ci-postgres
```

Wait until `pg_isready` reports that PostgreSQL is accepting connections before running Maven. The test database and credentials above are disposable examples. Reports are written to `backend/target/surefire-reports/`; review failures and skipped tests rather than relying on the build summary alone.

## Frontend

CI uses Node.js 22 and runs the following from `frontend/`:

```bash
npm ci --ignore-scripts
npm run typecheck
npm test
npm run build
```

The production build is uploaded as `frontend-dist`. Browser-based acceptance testing remains a separate activity.

## Data platform

See the [data test guide](../data-platform/tests/README.md). CI runs Python 3.11 unit and fixture tests with locked dependencies; mocked tests do not prove an ETL batch against PostgreSQL or reconciliation with source transactions. Run those checks separately against an isolated database when validating the data pipeline.
