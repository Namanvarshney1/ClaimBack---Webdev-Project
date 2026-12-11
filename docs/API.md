# ClaimBack REST API Documentation

Base URL (local development): `http://localhost:5000/api/v1`  
OpenAPI 3.0 Specification: [`docs/openapi.yaml`](./openapi.yaml)

---

## 1. Authentication & Security Model

- **Access Token**: Short-lived JWT sent via `Authorization: Bearer <token>`.
- **Refresh Token**: HttpOnly cookie (`claimback_refresh_token`) rotated on `POST /auth/refresh` and revoked on `POST /auth/logout` or `PATCH /auth/change-password`.
- **Account Status Enforcement**: `Suspended` or `Deactivated` users receive `403 Forbidden` even when presenting an otherwise unexpired JWT.
- **Multi-Tenant Isolation**: Business scope is resolved exclusively on the backend from authenticated `BusinessMembership` records (optional `X-Business-Id` header is verified against active memberships and rejected with `403` if unauthorized).
- **Rate Limits**:
  - Auth endpoints (`/auth/register`, `/auth/login`, `/auth/forgot-password`, `/auth/reset-password`): `authRateLimiter` (50 req / 15 min in production; relaxed in `NODE_ENV=test`).
  - CSV exports (`/exports/:resource`): `exportRateLimiter` (60 req / 15 min in production).
  - Global `/api/v1` API (excluding `/health`): `apiRateLimiter` (2000 req / 15 min in production; relaxed in development/test).

---

## 2. Standard Response & Error Format

**Success**:
```json
{
  "success": true,
  "message": "Descriptive message",
  "data": {}
}
```

**Error**:
```json
{
  "success": false,
  "message": "Human-readable error",
  "errors": [{ "field": "fromDate", "message": "Invalid date format" }]
}
```

Common status codes: `200`, `201`, `400` (malformed payload/business transition), `401` (unauthenticated/expired token), `403` (RBAC/tenant violation/suspended account), `404` (resource not found), `409` (conflict/duplicate/active lock), `413` (payload too large), `422` (schema/query/field validation error), `429` (rate limited), `500` (unexpected server error — stack traces are never exposed).

---

## 3. Roles & Permissions Summary

| Role | Code | Workspace Scope |
| --- | --- | --- |
| Super Admin | `super_admin` | Platform governance, global analytics, global audit logs, scheduled jobs |
| Manufacturer | `manufacturer` | Catalog, versioned policies, claim decisions, service dispatch, tenant analytics/audit logs |
| Retailer | `retailer` | Partner catalog view, purchase verification, linked claims, tenant analytics/audit logs |
| Service Center | `service_center` | Assigned dispatches, accept/decline, inspections, repair updates, final service reports, tenant analytics/audit logs |
| Customer | `customer` | Self product registration, Digital Warranty Pass, personal claims & responses, personal analytics (no audit log access) |

---

## 4. Analytics Endpoints (`/api/v1/analytics`)

All analytics compute live metrics directly from repository aggregation methods over UTC boundaries.

### Endpoints
- `GET /analytics/overview`
- `GET /analytics/trends`
- `GET /analytics/claims`
- `GET /analytics/registrations`
- `GET /analytics/services`
- `GET /analytics/businesses` (`super_admin` only)
- Role-explicit shortcuts: `GET /analytics/customer`, `/analytics/manufacturer`, `/analytics/retailer`, `/analytics/service-center`, `/analytics/platform`

### Date Filters (UTC)
| Parameter | Allowed Values | Metric Date Field |
| --- | --- | --- |
| `preset` | `today`, `7d`, `30d`, `90d`, `this_month`, `previous_month`, `custom`, `all` (default) | Claims: `submittedAt \|\| createdAt`; Registrations: `createdAt`; Service Requests: `createdAt`; Businesses/Users: `createdAt` |
| `fromDate`, `toDate` | `YYYY-MM-DD` (UTC inclusive `00:00:00.000Z` to `23:59:59.999Z`) | Required when `preset=custom`; `fromDate <= toDate` enforced |
| `granularity` | `month` (default), `day` | Bucketing for `trends` |

### Documented Calculations
- **Average Claim Resolution Time (`avgResolutionHours` / `avgResolutionDays`)**: Mean elapsed duration between `submittedAt || createdAt` and `resolvedAt || closedAt` for claims in `Resolved` or `Closed` states. Returns `null` when count is `0` (no division by zero).
- **Average Service Turnaround (`avgTurnaroundHours`)**: Mean duration between `acceptedAt || createdAt` and `completedAt` for completed service requests (`Repair Completed`, `Replacement Recommended`, `Unable to Repair`). Returns `null` when `0` completed.

---

## 5. Immutable Audit Logs (`/api/v1/audit-logs`)

- **Read-Only Guarantee**: No `POST`, `PATCH`, `PUT`, or `DELETE` HTTP endpoints exist. Repository enforces `Object.freeze` append-only storage.
- **Permissions**:
  - `super_admin`: All records, optional `businessId` filter.
  - `manufacturer`, `retailer`, `service_center`: Strictly scoped to the active `businessId` workspace (`403` on cross-tenant read).
  - `customer`: `403 Forbidden`.
- **Query Params**: `search`, `action`, `entityType`, `actorId`, `businessId` (Super Admin only), `fromDate`, `toDate`, `sortOrder` (`asc`/`desc`), `page`, `limit` (1–100).
- **Privacy**: Passwords, JWTs, refresh tokens, file binaries, and private upload buffers are stripped before persistence (`sanitizeMetadata`).

---

## 6. Scheduled Jobs & Reminders (`/api/v1/admin/scheduled-jobs`)

Strictly restricted to `super_admin`:

- `GET /admin/scheduled-jobs` — List registered jobs (`job_warranty_expiry_reminder`).
- `GET /admin/scheduled-jobs/:id` — Inspect configuration, last/next run timestamps, processed/failed counts.
- `POST /admin/scheduled-jobs/:id/run` — Execute batch immediately. Optional JSON body `{ "simulationDate": "YYYY-MM-DDTHH:mm:ss.sssZ" }` enables deterministic verification of reminder windows (`30`, `7`, `1` days before `warrantyExpiryDate`).
- `PATCH /admin/scheduled-jobs/:id/config` — Configure `enabled`, `intervalMs`, `batchSize`, and `reminderWindows` (sorted unique days).

**Deduplication**: Composite key `${registeredProductId}:${windowDays}:${expiryDateIso}` stored in `ReminderLog` guarantees zero duplicate alerts across repeated or overlapping runs. In-app notifications work even when no SMTP/email provider is configured (`email` channel status is honestly recorded as `skipped`).

---

## 7. CSV Exports (`/api/v1/exports/:resource`)

Supported `resource` values:
- `products` (Manufacturer, Retailer, Super Admin)
- `policies` (Manufacturer, Super Admin)
- `registrations` (All 5 roles, tenant/ownership filtered)
- `verifications` (Manufacturer, Retailer, Super Admin)
- `claims` (All 5 roles, tenant/ownership/assigned-SC filtered)
- `service-requests` (Service Center, Manufacturer, Super Admin)
- `audit-logs` (Manufacturer, Retailer, Service Center, Super Admin; Customers blocked with `403`)
- `analytics` (All 5 roles; tabular KPI & trend rows)

### Security Controls
- **Formula Injection Neutralization**: Any cell starting with `=`, `+`, `-`, `@`, `\t`, or `\r` (even after leading spaces) is prefixed with `'` and RFC-4180 CSV-escaped.
- **Field Allowlist (`fields` param)**: Only safe, role-approved column keys may be requested; requesting unknown/forbidden fields returns `422`.
- **Bounded Memory Batching**: Rows are streamed sequentially in batches (`BATCH_SIZE = 100`, capped at `MAX_EXPORT_ROWS = 5000`) rather than materializing unbounded JSON arrays in HTTP memory. Every export emits a `CSV_EXPORT_GENERATED` audit record.
