# Architecture overview

MIMP is a multi-tenant business-management application for food service, billiards, and karaoke. It is organized as a React client, a Spring Boot modular monolith, a PostgreSQL database, and a Python batch pipeline. This overview describes the repository's current components; consult the code and dated test evidence for the behavior of a particular build.

## Components

| Component | Responsibility |
| --- | --- |
| [Frontend](../../frontend/src/) | Provides the platform-admin and business workspaces, including orders, timed sessions, resource layouts, staff, and reports. |
| [Backend](../../backend/src/main/java/com/multiindustry/platform/modules/) | Exposes REST APIs and enforces business rules, authentication, authorization, and access scope. |
| PostgreSQL | Holds operational data in `public` and reporting structures in `analytics`; Flyway migrations live in the backend. |
| [Data pipeline](../../data-platform/pipeline/) | Extracts operational records, transforms and checks them, then loads the analytics mart in batches. |

The backend is deployed as one application but grouped by business module, including identity, tenant, catalog, resource, session, order, payment, configuration, analytics, and platform administration. Local [Docker Compose](../../docker-compose.yml) starts PostgreSQL, the backend, the frontend, and a scheduled ETL service.

## Identity and access

The domain distinguishes a business tenant from its branches. Business users operate within their assigned tenant and branch scope. The role model includes System Admin, Business Owner, Branch Manager, Cashier, and Staff; the latter is retained for existing accounts and future expansion. The current staff-account service allows creating manager and cashier accounts, while employee profiles may exist without a login. Endpoint annotations and service checks determine actual access.

System administration has a separate workspace and system tenant. The controlled bootstrap flow is intended for an authorized operator, not public registration. The [operations guide](../operations.md) explains the bootstrap and the legacy demo-account safeguards.

## Operational and analytical data

The business workspace uses server-backed resources and orders. Food-service orders can be associated with a table; billiards and karaoke sessions also capture time-based pricing. Payments are simulated. Floor plans store placements by branch and zone and refer to existing resources rather than replacing them.

Operational dashboard metrics and payment reconciliation read operational data. Analytical reports use the `analytics` mart populated by the ETL process. A batch cutoff, replay window, and processing time affect report freshness. Late-arriving changes outside the replay window need separate reconciliation and potentially a controlled backfill. These sources should not be presented as identical real-time views.

## Verification and limitations

The [CI workflow](../../.github/workflows/ci.yml) defines backend verification against an isolated PostgreSQL service, frontend checks, and Python data tests. The real ETL integration scenario intentionally skipped by the backend baseline requires separate evidence. Consult the [testing guide](../testing.md) and current test results when evaluating a particular build.

Local Compose and demo accounts are for development. Production deployment, recovery objectives, ongoing monitoring, and additional security and operational testing require separate work.
