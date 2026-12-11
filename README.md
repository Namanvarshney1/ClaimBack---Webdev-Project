# ClaimBack — Track. Claim. Relax.

Multi-tenant warranty registration, digital warranty pass, claim adjudication, service operations, and operational analytics SaaS platform.

> **Datastore Notice**: Parts 1–4 are verified using the modular **in-memory repository mode** (`MONGODB_ENABLED=false`, `DATA_STORE=memory`). Complete Mongoose models and indexes are included and ready for manual MongoDB connection per [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md).

---

## Project Architecture & Completed Parts

| Part | Scope | Status |
| --- | --- | --- |
| **Part 1** | Foundation, Stitch Design System, JWT + Refresh Cookies Auth, RBAC, Users, Multi-Tenant Workspaces & Relationships | Complete |
| **Part 2** | Manufacturer Product Catalog, Versioned Warranty Policies, Customer Registration, Private Invoice Upload, Digital Warranty Pass, Public Privacy-Safe QR Verification | Complete |
| **Part 3** | Claims State Machine (`CB-YYYY-XXXXXX`), Eligibility Engine, Manufacturer Review, Info Requests, Customer Cancellation, Service Center Dispatches, Inspection/Repair Reports, Timeline & Notifications | Complete |
| **Part 4** | Role-Scoped UTC Analytics, Immutable Audit Trail, Warranty Expiry Reminder Scheduler, Formula-Safe CSV Exports, Lazy-Loaded Production Readiness & Documentation | Complete |

---

## Technology Stack

- **Frontend**: React 19 (JavaScript), Vite 6, React Router 7, Tailwind CSS 3 (Stitch dark sage visual system: `#121613`, `#171E19`, `#202A23`, `#789477`, `#A8B9A1`, `#E8EDE5`, `#C29A64`, `#C97870`)
- **Backend**: Node.js, Express 4 (JavaScript), Zod validation, `bcryptjs`, `jsonwebtoken`, `multer`, `qrcode`, `helmet`, `express-rate-limit`
- **Database Readiness**: Mongoose schemas & indexes (`MONGODB_ENABLED=false` during Parts 1–4)
- **Testing**: Node native test runner (`node --test`) & Playwright Chromium E2E

---

## Folder Structure

```text
ClaimBack/
├── backend/
│   ├── src/
│   │   ├── config/          # env, constants, isolated database bootstrap
│   │   ├── middleware/      # authenticate, rbac, tenant, validate, rateLimit, error
│   │   ├── models/          # Mongoose schemas (Parts 1–4)
│   │   ├── modules/         # auth, users, businesses, products, warranties, registrations,
│   │   │                    # files, claims, serviceRequests, notifications, analytics,
│   │   │                    # auditLogs, jobs, exports
│   │   ├── repositories/    # repository registry + memory implementations
│   │   └── utils/           # AppError, apiResponse, csv, dateRange, requestContext
│   └── tests/               # part1.test.js .. part4.test.js
├── frontend/
│   ├── src/
│   │   ├── api/             # Centralized HTTP client & endpoint modules
│   │   ├── components/      # layout (AppShell, ProtectedRoute), ui, part2, part3, part4
│   │   ├── config/          # Role navigation registry
│   │   ├── context/         # AuthContext (JWT + cookie refresh restoration)
│   │   └── pages/           # Role dashboards, portals, analytics, audit logs, jobs
│   └── tests/               # part1.e2e.mjs .. part4.e2e.mjs
└── docs/
    ├── SRS.md               # Authoritative requirements specification
    ├── openapi.yaml         # OpenAPI 3.0.3 API specification
    ├── API.md               # REST API, calculations & security guide
    └── DEPLOYMENT.md        # Production setup, MongoDB cutover & integrations
```

---

## Getting Started

### Prerequisites
- Node.js 20+ and npm

### 1. Backend Setup & Run
```bash
cd backend
npm install
# Create backend/.env from backend/.env.example if needed
npm run dev
```
Backend listens on `http://localhost:5000` (`GET /api/v1/health`).

### 2. Frontend Setup & Run
```bash
cd frontend
npm install
npm run dev
```
Frontend listens on `http://localhost:5173` and proxies `/api` to `http://localhost:5000`.

### 3. Production Build
```bash
cd frontend
npm run build
```

---

## Testing

### Backend Unit & Integration Tests
```bash
cd backend
npm test
```
Runs `tests/part1.test.js`, `tests/part2.test.js`, `tests/part3.test.js`, and `tests/part4.test.js`.

### Playwright End-to-End Tests
Start the backend (`http://localhost:5000`) and frontend (`http://localhost:5173`), then run from `frontend/`:
```bash
npm run test:e2e
npm run test:e2e:part2
npm run test:e2e:part3
npm run test:e2e:part4
```

---

## Seeded Demo Accounts (In-Memory Mode)

All seeded active demo accounts share the password `ClaimBack@2026`:

| Role | Email | Notes |
| --- | --- | --- |
| Super Admin | `admin@claimback.demo` | Global analytics, audit logs, scheduled job controls |
| Manufacturer (Primary) | `manufacturer@novatech.demo` | NovaTech Electronics workspace |
| Manufacturer (Secondary) | `manufacturer@veridian.demo` | Veridian Hardware Systems workspace (tenant isolation verification) |
| Retailer | `retailer@circuitlane.demo` | CircuitLane Retail purchase verification & linked claims |
| Service Center | `service@apexrepair.demo` | Apex Repair Hub assigned repairs & final reports |
| Customer | `customer@claimback.demo` | Maya Lin — registered products, passes, claims |
| Suspended User | `suspended@claimback.demo` | Blocked account (`403` enforcement verification) |

---

## Documentation
- [`docs/API.md`](docs/API.md) — Endpoint summary, analytics formulas, audit rules, CSV security
- [`docs/openapi.yaml`](docs/openapi.yaml) — OpenAPI 3.0.3 schema
- [`docs/DEPLOYMENT.md`](docs/DEPLOYMENT.md) — Production readiness, MongoDB manual connection, external email/storage integration
