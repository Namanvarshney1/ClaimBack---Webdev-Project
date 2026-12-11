# ClaimBack Deployment & Production Configuration Guide

## 1. Current Architecture Mode (Parts 1–4 Complete)

By design for Parts 1–4 development verification:
- `MONGODB_ENABLED=false`
- `DATA_STORE=memory`
- `backend/src/config/database.js` remains isolated and disconnected at startup.
- Data is stored in modular in-memory repositories (`backend/src/repositories/memory/*`) seeded cleanly on startup via `store.js`.
- Mongoose schemas and indexes for **all entities across Parts 1–4** exist in `backend/src/models/*.model.js`, ready for post-Part 4 MongoDB repository implementation.
- **Honest Capability Note**: Because `MONGODB_ENABLED=false` and no external SMTP/object-storage provider is configured yet, persistence resets on backend restart and email alerts report `skipped` while in-app notifications succeed reliably.

---

## 2. Environment Variables (`backend/.env`)

Copy `backend/.env.example` to `backend/.env` and customize before production deployment:

| Variable | Default / Example | Purpose |
| --- | --- | --- |
| `NODE_ENV` | `development` / `production` | Controls production stack-trace suppression, cookie flags, and strict rate limits |
| `PORT` | `5000` | Express server listen port |
| `CORS_ORIGIN` | `http://localhost:5173` | Allowed frontend origin(s) with credentials |
| `JWT_ACCESS_SECRET` | `<strong-random-64-char>` | Required signing secret for short-lived access JWTs (never hardcode in source) |
| `JWT_REFRESH_SECRET` | `<strong-random-64-char>` | Required signing secret for refresh cookies |
| `JWT_ACCESS_EXPIRES_IN` | `15m` | Access token TTL |
| `JWT_REFRESH_EXPIRES_IN` | `7d` | Refresh cookie TTL |
| `DATA_STORE` | `memory` (`mongodb` post-cutover) | Active repository adapter switch |
| `MONGODB_ENABLED` | `false` (`true` post-cutover) | Enables database connection bootstrap |
| `MONGODB_URI` | `mongodb+srv://...` | MongoDB connection string (kept unset while `MONGODB_ENABLED=false`) |
| `UPLOAD_DIR` | `./uploads` | Local upload storage path during development |
| `SCHEDULER_ENABLED` | `true` (`false` in `test`) | Enables automatic interval scheduling on server start |
| `SCHEDULER_INTERVAL_MS` | `300000` | Interval in milliseconds for background scheduler polls |
| `SCHEDULER_BATCH_SIZE` | `100` | Batch scan limit per reminder execution |
| `WARRANTY_REMINDER_WINDOWS` | `30,7,1` | Comma-separated UTC days-before-expiry notification windows |

---

## 3. Manual MongoDB Connection Procedure (Post-Part 4)

All business services consume repository abstractions from `backend/src/repositories/index.js` without direct datastore coupling.

When connecting MongoDB manually after Part 4 review:
1. Implement Mongoose-backed repository classes matching each existing repository interface in `backend/src/repositories/memory/*` (including `AuditLog`, `ScheduledJob`, `ReminderLog`, and analytics `aggregateMetrics`/`aggregateSummary`).
2. Ensure Mongoose models in `backend/src/models/*` are connected inside `backend/src/config/database.js` when `MONGODB_ENABLED=true`.
3. Update `backend/src/repositories/index.js` to select Mongo repositories when `env.DATA_STORE === 'mongodb'` and `env.MONGODB_ENABLED === true`.
4. Set `MONGODB_ENABLED=true`, `DATA_STORE=mongodb`, and `MONGODB_URI=<connection-string>` in `backend/.env`.
5. Run index synchronization against MongoDB so compound indexes on `Claim`, `ClaimActivity`, `ServiceRequest`, `Notification`, `AuditLog`, `ScheduledJob`, and `ReminderLog` are active.

---

## 4. Storage, Email & Scheduler Integrations

### File Storage (`backend/src/modules/files/storage/`)
- Files use the `LocalStorageAdapter` interface (`save`, `readStream`, `delete`) and strict authorization (`file.service.js`)—never exposed via unauthenticated static file serving.
- To migrate to AWS S3 / GCS / Azure Blob Storage, implement a new storage adapter conforming to the same interface without altering `file.service.js`, `registration.service.js`, or `claim.service.js`.

### Email Provider (`backend/src/modules/notifications/emailProvider.service.js`)
- Currently returns `{ status: 'skipped', reason: 'Email transport provider is not configured' }` when no SMTP/API transport is wired.
- Plug in Nodemailer / Resend / SES inside `emailProvider.service.js`; in-app notifications and workflow mutations remain non-blocking even if email delivery fails.

### Scheduled Jobs (`backend/src/modules/jobs/scheduler.service.js`)
- Starts safely after HTTP listen in `backend/src/server.js` and clears intervals cleanly on `SIGINT`/`SIGTERM`.
- Uses an overlap lock to prevent concurrent execution of `job_warranty_expiry_reminder` within the running Node process.
- In horizontally scaled multi-instance production deployments, run the scheduler on a dedicated single worker replica or add a distributed lock collection in MongoDB before enabling across multiple instances.

---

## 5. Production Build & Security Checklist

1. **Frontend Static Build**:
   ```bash
   cd frontend
   npm run build
   ```
   Outputs optimized route-split bundles to `frontend/dist/`. Serve behind Nginx/CDN with SPA history fallback to `index.html` and API reverse proxy for `/api/v1/*`.
2. **Backend Security Verification**:
   - Use strong 256-bit random values for `JWT_ACCESS_SECRET` and `JWT_REFRESH_SECRET`.
   - Terminate TLS (HTTPS) at the reverse proxy so HttpOnly `Secure` cookies and HSTS headers operate properly (`NODE_ENV=production`).
   - Do not expose `/uploads` directly via Nginx or Express `express.static`.
   - Keep `errorHandler` in `NODE_ENV=production` so internal error details and stack traces are never sent to clients.
