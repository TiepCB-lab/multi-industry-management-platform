# API documentation

MIMP exposes versioned REST endpoints under `/api/v1`. When the backend is running locally, open [Swagger UI](http://localhost:8080/swagger-ui.html) for the generated API reference. Controller annotations, validation, and authorization rules in the backend remain the source of truth for the running version.

Verify integrations against the running service, including endpoint paths, authorization, validation, and error responses. Demo credentials are strictly for local, disposable environments and must not be used in production.

The backend currently includes endpoints for authentication, tenants and branches, staff accounts, catalog items, resources and zones, floor plans, sessions, orders, simulated payments, configuration, analytics, and platform administration. Authentication and authorization requirements vary by endpoint; do not assume every route has the same access rules.
