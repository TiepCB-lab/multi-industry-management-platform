# MIMP — Multi-Industry Management Platform

[![CI](https://github.com/TiepCB-lab/multi-industry-management-platform/actions/workflows/ci.yml/badge.svg?branch=main)](https://github.com/TiepCB-lab/multi-industry-management-platform/actions/workflows/ci.yml)

MIMP is a multi-tenant, multi-branch management platform for restaurants, billiards venues, and karaoke businesses. It brings table and room management, point-of-sale workflows, staff administration, and reporting together in a single workspace.

**Project status:** This is a development and demonstration project, not a production deployment. Payments are simulated. The current interface and some historical design documents are in Vietnamese; the guides linked below are in English.

## What it does

- **Platform administration:** manage customer businesses and their owner accounts from a separate system-admin workspace.
- **Branch operations:** manage staff profiles, branch access, product catalogs, pricing policies, tables, and rooms.
- **Floor plans:** arrange existing resources by branch and zone; open the corresponding operational workflow from the saved plan.
- **Orders and sessions:** create restaurant orders, manage timed billiards and karaoke sessions, transfer tables or rooms, and record simulated payments.
- **Reporting:** explore business metrics, sales, and resource usage. The dashboard and payment reconciliation use operational data; analytical reports also use a batch-populated data mart, so freshness differs by screen.

## Architecture

The backend is a Spring Boot modular monolith with tenant- and branch-scoped business modules. A React single-page application communicates with its REST API. PostgreSQL stores operational data and the analytics schema; a Python ETL process extracts, transforms, and loads reporting data on a schedule.

```text
React + TypeScript SPA  ──REST──>  Spring Boot modular monolith
                                            │
                                  PostgreSQL: operational data
                                            │
                                   Python batch ETL
                                            │
                                  PostgreSQL: analytics mart
```

| Layer | Main technologies |
| --- | --- |
| Backend | Java 25, Spring Boot 4.1, Spring Security, Spring Data JPA, Flyway, Maven |
| Frontend | React 19, TypeScript, Vite, React Router, TanStack Query, Tailwind CSS, Recharts |
| Data | PostgreSQL 16, Python 3.11, SQLAlchemy, pandas |
| Development and CI | Docker Compose, GitHub Actions |

See the [architecture overview](docs/architecture/00-overview.md), [API overview](contracts/README.md), [testing guide](docs/testing.md), and [operations guide](docs/operations.md). The [architecture index](docs/architecture/README.md) provides an entry point to the available design documentation.

## Repository structure

```text
backend/                 Spring Boot application, migrations, and tests
frontend/                React application and frontend tests
data-platform/pipeline/  Python ETL pipeline
data-platform/tests/     Data pipeline unit and fixture tests
contracts/               API documentation and historical contract
docs/                    Architecture, UI, and project documentation
docker-compose.yml       Local PostgreSQL, backend, frontend, and ETL services
```

## Run locally

The following steps are intended for a local development environment. Install Docker with Compose and make sure the configured ports are available. For frontend development outside Docker, use Node.js 22 (22.12 or newer); backend development requires Java 25 and Maven.

1. Copy `.env.example` to `.env`, then set a local PostgreSQL password and a unique `JWT_SECRET` of at least 32 bytes. Keep `.env` private and outside version control.

   ```powershell
   Copy-Item .env.example .env
   ```

   On macOS/Linux, use `cp .env.example .env` instead.

2. Start the services from the repository root:

   ```bash
   docker compose up --build
   ```

3. Open the frontend at `http://localhost:5173`, the backend health endpoint at `http://localhost:8080/actuator/health`, or the API reference at `http://localhost:8080/swagger-ui.html`. Ports can be changed in `.env`.

Flyway migrations run when the backend starts. The ETL service starts with Compose and updates the analytics mart periodically; its default interval is 60 seconds, with a five-minute replay window. Late commits outside that window can require a separate, controlled backfill. A healthy container alone does not prove end-to-end business flows or reporting accuracy.

### Demo data

The extended dataset and demo accounts are loaded separately, not by the regular application startup. Follow the [demo seed guide](backend/scripts/SEED_GUIDE.md) on a disposable local test/demo database only. The legacy V6 migration also contains demo accounts; see the [operations guide](docs/operations.md) before using an existing database or configuring a production profile. Never use demo credentials or default secrets for a real deployment.

To work on the frontend separately, start PostgreSQL and the backend, then run:

```bash
cd frontend
npm ci
npm run dev
```

The Vite development server and the Compose frontend both normally use port 5173; run one at a time or configure another port.

## Testing and CI

GitHub Actions runs independent backend, frontend, and data-unit jobs on pushes, pull requests, and manual runs. The backend job uses a dedicated PostgreSQL 16 test service, enables Flyway validation, checks that the PostgreSQL test classes run, and uploads Surefire reports. `dashboardMatchesMartAfterRealBatch` is intentionally skipped in the baseline job because it requires a separate real ETL container; a passing baseline does not prove that scenario.

Frontend checks:

```bash
cd frontend
npm ci
npm run typecheck
npm test
npm run build
```

Data-platform unit and fixture tests (Linux / Python 3.11):

```bash
cd data-platform
python -m pip install --only-binary :all: --require-hashes -r pipeline/requirements.lock
python -m unittest discover -s tests -v
```

These data tests include mocks and fixtures; they do not replace an ETL run and reconciliation against a real, isolated PostgreSQL database. See the [testing guide](docs/testing.md) for backend test-database setup and the [CI workflow](.github/workflows/ci.yml) for the exact automated checks. Use the relevant CI run and its artifacts for current results.

## Security and operational boundaries

- Authentication uses JWT and role-based authorization, with tenant and branch checks in the backend.
- The existing configuration, sample data, and Compose defaults are for local development. Production requires separate secrets, a reviewed configuration, verified backups and recovery, monitoring, and further security and operational testing.
- Do not modify an applied migration to address a Flyway checksum mismatch. Investigate the affected database and test any repair against an independent copy first; see the [V6 notes](docs/operations.md#flyway-validation-and-existing-databases).
- PWA installation and staff self-service are future ideas, not features claimed by this release.

## Team

MIMP was built collaboratively. Bảo Tiệp Cù worked across the React interface, core backend modules, integration, and release preparation. Âu Nguyễn worked across the data platform, ETL, reporting integration, operational testing, and demo preparation.

## License

See [LICENSE](LICENSE).
