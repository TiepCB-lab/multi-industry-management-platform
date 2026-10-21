# Frontend Technology

## Decision

The Windows-first management client uses **React 19 + TypeScript + Vite + Tailwind CSS 4 + shadcn/ui**, with **React Router** for declarative client routing and **TanStack Query (React Query) + Axios** for server state management and backend communication.

The frontend is a standalone application in `frontend/` and communicates with the Spring Boot backend through the versioned REST API under `/api/v1`.

The first target is a desktop-sized Windows workflow (browser or packaged desktop shell, to be decided separately). The frontend should use responsive layouts so core tasks remain usable on smaller screens. A dedicated mobile application is a later product decision and does not change the backend API boundary.

## Technology responsibilities

| Technology | Package | Responsibility |
| --- | --- | --- |
| React | `react`, `react-dom` (^19.3.0) | Component-based application UI and reactive state |
| TypeScript | `typescript` (^7.0.2) | Static typing for domain entities, API payloads, and UI props |
| Vite | `vite` (^8.3.5) | Fast HMR dev server and optimized production asset bundling |
| Tailwind CSS | `tailwindcss`, `@tailwindcss/vite` (^4.3.3) | Utility-first styling engine and design token system |
| shadcn/ui | `clsx`, `tailwind-merge` | Project-owned accessible UI components (Radix primitives styled with Tailwind) |
| React Router | `react-router-dom` (^7.18.4) | Declarative client-side routing, nested layouts, and route navigation |
| TanStack Query | `@tanstack/react-query` (^5.104.5) | Async server state synchronization, automated caching, background revalidation, and mutation lifecycle |
| Axios | `axios` (^1.20.0) | Standardized HTTP client with typed request/response interceptors (auth token, branch header, RFC 7807 errors) |
| Lucide React | `lucide-react` (^1.61.0) | Consistent icon system for navigation, status indicators, and actions |

Tailwind is the styling system, not a complete component library. Add shadcn/ui components as screens need them instead of generating the whole component catalog up front.

## Project layout

```text
frontend/
├── src/
│   ├── app/                      # App entry composition, router setup, global providers
│   │   └── App.tsx               # QueryClientProvider, BrowserRouter, Route definitions
│   ├── modules/                  # Feature UI grouped by business capability
│   │   ├── auth/                 # Login & authentication UI
│   │   ├── dashboard/            # Executive & branch operational overview
│   │   ├── resources/            # Tables, rooms, karaoke suites management
│   │   ├── sessions/             # Real-time billiard / karaoke / sports sessions
│   │   ├── orders/               # Order management & POS cart
│   │   └── reports/              # Read-only operational & revenue analytics
│   ├── shared/
│   │   ├── api/                  # Backend API client, interceptors & shared API types
│   │   │   └── apiClient.ts      # Axios instance, Bearer token, X-Branch-Id, RFC 7807 ProblemDetail
│   │   ├── components/           # Shared UI components (shadcn/ui buttons, cards, dialogs)
│   │   └── lib/                  # Utilities (cn helper for Tailwind class merging)
│   │       └── utils.ts
│   ├── index.css                 # Global CSS and Tailwind directives
│   └── main.tsx                  # React DOM mount point
├── components.json               # shadcn/ui configuration
├── tsconfig.json                 # TypeScript project configuration
├── tsconfig.app.json             # App TypeScript configuration with path alias (@/*)
├── vite.config.ts                # Vite build & dev proxy configuration
└── package.json                  # Dependencies & scripts
```

Feature pages call the backend API via TanStack Query and `apiClient`. Pricing, permissions, tenant isolation, and state transitions remain authoritative in the backend.

## Module ownership & responsibilities

To maintain rapid and parallel execution in a 2-member team, frontend responsibilities are partitioned by business capability:

- **Thành viên 1 (Backend Core & Administration Lead)**:
  - Frontend core foundation: Vite configuration, React Router shell, Tailwind tokens, `apiClient.ts` interceptors (JWT injection, active branch header `X-Branch-Id`, RFC 7807 `ProblemDetail` parsing).
  - Feature modules: `auth/` (Login & role-based redirection), `dashboard/` (Tenant & Branch overview metrics), `resources/` (Tables, rooms, and karaoke suites management).
- **Thành viên 2 (Data Engineering & Operations Lead)**:
  - Feature modules: `sessions/` (Real-time billiard/karaoke session board, live timer, table switching, session termination), `orders/` (POS F&B cart, menu item selection, single-invoice settlement), `reports/` (Operational KPI charts, revenue analytics consuming the Star Schema Data Mart).

## Routing & Navigation Architecture

Routing is managed declaratively by `react-router-dom`:

- **Main Navigation Shell**: Top navigation bar displaying operational modules (`Tổng quan`, `Bàn / Phòng`, `Phiên Bi-a / Karaoke`, `Đơn hàng`, `Báo cáo`).
- **Route Definitions**:
  - `/dashboard`: Operational overview and quick metrics.
  - `/login`: User authentication screen.
  - `/resources`: List and status grid of physical assets (billiard tables, karaoke rooms, sports fields).
  - `/sessions`: Real-time session tracker with start/stop/duration actions.
  - `/orders`: F&B order placement, item additions, invoice review.
  - `/reports`: Aggregated branch and tenant reporting.

## Server State & API Client Architecture

Communication with Spring Boot is centralized in `src/shared/api/apiClient.ts`:

1. **Request Interceptor**:
   - Automatically injects `Authorization: Bearer <access_token>` from browser storage.
   - Automatically attaches `X-Branch-Id: <active_branch_id>` header so the backend scopes data to the currently active branch.
2. **Response Interceptor & RFC 7807 ProblemDetail**:
   - Backend error responses adhere to the standard Spring Boot RFC 7807 `ProblemDetail` specification (`type`, `title`, `status`, `detail`, `instance`, `invalidParams`).
   - The interceptor extracts the human-readable `detail` or `title` and wraps it in a typed JavaScript Error containing the full problem structure.
   - Automatically detects HTTP 401 Unauthorized to trigger token cleanup and login redirection.
3. **TanStack Query Integration**:
   - `QueryClient` defaults configured with a 1-minute `staleTime` and disabled window-focus refetches to avoid duplicate requests in busy desktop environments.
   - Example query usage:
     ```tsx
     import { useQuery } from "@tanstack/react-query";
     import { apiClient } from "@/shared/api/apiClient";

     export function useResources(branchId: string) {
       return useQuery({
         queryKey: ["resources", branchId],
         queryFn: async () => {
           const { data } = await apiClient.get(`/resources?branchId=${branchId}`);
           return data;
         },
         enabled: Boolean(branchId),
       });
     }
     ```

## Local development

Use Node.js 22 LTS (22.12 or later) and npm.

```powershell
cd frontend
npm install
npm run dev
```

The Vite development server proxies `/api` to `http://localhost:8080`. Set `VITE_API_BASE_URL` in `frontend/.env.local` only when a different API base path is needed. Do not put secrets in `VITE_*` variables; Vite embeds them in the browser bundle.

To add individual shadcn/ui components after setup:

```powershell
npx shadcn@latest add button card dialog input table
```

## Backend integration

- The browser calls `/api/v1/**`; the Vite development proxy forwards these requests to Spring Boot.
- The production Nginx configuration serves the built SPA and proxies `/api/**` to the backend, keeping the browser on one origin.
- Keep request and response types aligned with the API contract in `docs/architecture/06-api-contracts.md`. Generate a TypeScript API client from OpenAPI when the contract and endpoints stabilize.
- Show loading, empty, validation, authorization, and server-error states in each feature rather than embedding business rules in React.

## Desktop and mobile evolution

The current React app is a web SPA suitable for Windows browsers. If the product later requires an installable Windows desktop shell, evaluate Electron or Tauri without moving backend responsibilities into the desktop app. A future mobile app may be a separate React Native client that consumes the same REST API and shares API types where practical; mobile UI components are not assumed to be reusable from this web app.

