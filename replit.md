# Workspace

## Overview

Vendor & Procurement Control System — a production-ready multi-tenant procurement web application. Phase 1 (Foundation) is complete. Built with Express + PostgreSQL backend and React + Vite frontend.

## Stack

- **Monorepo tool**: pnpm workspaces
- **Node.js version**: 24
- **Package manager**: pnpm
- **TypeScript version**: 5.9
- **API framework**: Express 5
- **Database**: PostgreSQL + Drizzle ORM
- **Validation**: Zod (`zod/v4`), `drizzle-zod`
- **API codegen**: Orval (from OpenAPI spec)
- **Build**: esbuild (CJS bundle)
- **Frontend**: React + Vite, Tailwind CSS, shadcn/ui, React Query

## Structure

```text
artifacts-monorepo/
├── artifacts/              # Deployable applications
│   ├── api-server/         # Express API server (auth, tenants, users, roles, dashboard)
│   └── procurement/        # React frontend (the main web app at /)
├── lib/                    # Shared libraries
│   ├── api-spec/           # OpenAPI spec + Orval codegen config
│   ├── api-client-react/   # Generated React Query hooks
│   ├── api-zod/            # Generated Zod schemas from OpenAPI
│   └── db/                 # Drizzle ORM schema + DB connection
├── scripts/                # Utility scripts
│   └── src/seed.ts         # Database seed script
```

## Phase 1 — Foundation (Completed)

### Features Built
1. **Authentication** — login/logout/session (bcrypt + express-session); forgot/reset password via SMTP email (60-min token, SHA-256 hashed, single-use)
2. **Multi-tenant** — tenants table with code, logo, branch code, active status
3. **User management** — users with roles, tenant isolation
4. **Roles** — Superadmin, Admin, GA (slug-based)
5. **Role-based access control** — middleware enforcing per-role permissions
6. **Dashboard** — stats cards for tenants and users
7. **Admin panel pages** — Dashboard, Tenants, Users, Roles
8. **Error handling** — inline error/success banners in all forms; clean 409 Conflict responses for duplicate code/email; friendly login error messages
9. **Session cookies** — `credentials: 'include'` on all API requests ensures auth cookies are always sent

### Database Schema
- `tenants` — multi-tenant companies
- `roles` — superadmin, admin, ga
- `users` — linked to tenant + role, bcrypt passwords

### Default Accounts
| Role | Email | Password |
|------|-------|----------|
| Superadmin | superadmin@system.com | password123 |
| Admin | admin@gsmtenant.com | password123 |
| GA | ga@gsmtenant.com | password123 |

### Sample Tenant
- **PT Gemilang Sukses Mandiri** — code: GESM

## API Endpoints

- `POST /api/auth/login` — Login
- `POST /api/auth/logout` — Logout
- `GET /api/auth/me` — Get current user
- `GET/POST /api/tenants` — List/Create tenants (superadmin)
- `GET/PUT/DELETE /api/tenants/:id` — Get/Update/Delete tenant (superadmin)
- `GET/POST /api/users` — List/Create users
- `GET/PUT/DELETE /api/users/:id` — Get/Update/Delete user
- `GET /api/roles` — List all roles
- `GET /api/dashboard/stats` — Dashboard statistics

## Phase 1.5 — Tenant Identity (Completed)

### Features Built
1. **Company Profile** — full profile per tenant (company name, legal name, logo, address, city, province, country, postal code, phone, email, website, NPWP, NPWP address)
2. **Logo Upload** — presigned URL flow to GCS-backed object storage; logo served at `/api/storage/objects/...`; logo shown in sidebar header if available
3. **Letterheads** — per-tenant letterheads (name, logo, header text, address, phone, email, NPWP, isDefault); only one default allowed
4. **Settings section** in sidebar (visible to Admin + Superadmin); GA cannot access Settings

### Database Tables Added
- `tenant_profiles` — one-to-one with tenants (unique constraint on tenant_id)
- `letterheads` — many-to-one with tenants; business logic enforces single default

### Object Storage
- Bucket provisioned via GCS (Replit App Storage)
- `POST /api/storage/uploads/request-url` — returns presigned PUT URL
- `GET /api/storage/objects/:path` — streams object content
- Logo stored as `objectPath` (e.g. `/objects/uploads/<uuid>`) in DB

### New API Endpoints
- `GET /api/settings/profile` — get tenant profile
- `PUT /api/settings/profile` — create or update profile
- `GET /api/settings/letterheads` — list letterheads
- `POST /api/settings/letterheads` — create letterhead
- `PUT /api/settings/letterheads/:id` — update letterhead
- `DELETE /api/settings/letterheads/:id` — delete letterhead
- `PUT /api/settings/letterheads/:id/set-default` — set as default

### PDF System Integration (Future)
To generate PDFs for SPK/PO, call:
```typescript
// 1. Get tenant profile (company identity)
GET /api/settings/profile

// 2. Get default letterhead (document header template)
const defaultLH = letterheads.find(l => l.isDefault)

// 3. Logo URL construction
const logoUrl = `${API_BASE}/storage${profile.logoPath}`
const lhLogoUrl = `${API_BASE}/storage${defaultLH.logoPath}`
```
Each letterhead contains all fields needed for a PDF header: headerText, address, phone, email, NPWP, and optional logo.

## Phase 3 — Document Revision Workflow (Completed)

### Features Built
1. **Controlled revision system** — approved documents are locked from direct edits; changes require a formal revision request
2. **Revision lifecycle** — Draft → Submitted → Approved / Rejected; tracked in `document_revisions` table
3. **Snapshot-based revisions** — on creation, current header and items are cloned into `snapshot_header_json` / `snapshot_items_json`; editing the revision updates the snapshot, not the live document
4. **Revision approval** — when approved, the snapshot replaces the live document's header and items, and `current_revision_no` increments atomically
5. **Revision rejection** — document remains at its current approved state unchanged; rejected revision preserved in history for audit
6. **Document number versioning** — approved document displays `Rev N` suffix once `current_revision_no > 0`
7. **Comprehensive audit logging** — `document_logs` table records every action: DOCUMENT_CREATED, DOCUMENT_UPDATED, DOCUMENT_SUBMITTED, DOCUMENT_APPROVED, DOCUMENT_REJECTED, HEADER_UPDATED, ITEM_ADDED, ITEM_UPDATED, ITEM_REMOVED, REVISION_CREATED, REVISION_UPDATED, REVISION_SUBMITTED, REVISION_APPROVED, REVISION_REJECTED
8. **Edit protection** — `PUT /documents/:id` and item CRUD blocked at `assertDocEditAccess` for approved status; only draft/revision_requested/revised are editable
9. **Duplicate prevention** — only one active (draft or submitted) revision per document at a time

### Database Changes
- `procurement_documents.current_revision_no INTEGER NOT NULL DEFAULT 0` — tracks applied revision count
- `document_revisions` — revision proposals with status, snapshots, reviewer info
- `document_logs` — comprehensive per-document action audit trail

### New API Endpoints
- `GET /api/documents/:id/revisions` — list all revisions for a document
- `POST /api/documents/:id/revisions` — create revision draft (clones current state)
- `GET /api/documents/:id/revisions/:revId` — get revision detail
- `PUT /api/documents/:id/revisions/:revId` — update revision header/items/changeSummary
- `POST /api/documents/:id/revisions/:revId/submit` — submit revision for review
- `POST /api/documents/:id/revisions/:revId/approve` — approve revision (Admin+, applies snapshot to doc)
- `POST /api/documents/:id/revisions/:revId/reject` — reject revision (Admin+, doc unchanged)

### New Frontend Routes
- `/documents/:id/revisions/:revId` — `RevisionForm.tsx` — edit revision header + line items, submit

### Key Helpers
- `artifacts/api-server/src/lib/doc-log.ts` — `logDocEvent()` — non-fatal structured document log writer
- `artifacts/api-server/src/routes/revisions.ts` — full revision CRUD + lifecycle routes

## Phase 2 — Procurement Features (Completed)

### Features Built
1. **Vendor management** — per-tenant vendors (Admin/Superadmin CRUD), global vendors (Superadmin only), GA read-only. Auto-generated vendor codes with yearly sequences.
2. **Vendor code generation** — format `{TENANT_CODE}-VND-{YEAR}-{NNNN}` for tenant vendors; `GLOBAL-VND-{YEAR}-{NNNN}` for global. Atomic upsert on `vendor_number_sequences` table prevents race conditions. Sequence resets yearly.
3. **SPK/PO documents** — multi-item procurement documents, per-item PPN/PPh tax calculations, auto document number `SPK/GESM/JKT/III/2026/0001` via `document_sequences`
4. **Approval workflow** — Submit → Approve/Reject/Request Revision → Revised → Approved; full approval log history
5. **Realizations** — document-level actual cost tracking (amount, date, reference no, notes)
6. **Expenses** — additional expense tracking per document
7. **Audit Logs** — tenant-scoped action log; visible to Admin+Superadmin

### Database Tables Added
- `vendors` — vendor master data; `vendor_code` has unique constraint
- `vendor_number_sequences` — atomic sequence table; unique on `(scope_key, year)`; scope_key = "GLOBAL" or "TENANT_{id}"
- `procurement_documents` — SPK/PO with status machine
- `document_items` — line items with tax fields
- `approval_logs` — approval history per document
- `document_realizations` — actual spending records
- `audit_logs` — all user actions

### Permission Matrix
| Action | Superadmin | Admin | GA |
|--------|-----------|-------|----|
| Vendors global CRUD | ✓ | ✗ | ✗ |
| Vendors tenant CRUD | ✓ | own tenant | view |
| Documents create/edit | ✓ | ✓ | own docs |
| Documents approve | ✓ | ✓ | ✗ |
| Realizations/Expenses | ✓ | ✓ | ✓ |
| Audit Logs view | ✓ | own tenant | ✗ |

### New API Endpoints
- `GET/POST /api/vendors` — vendor list/create
- `GET/PUT/DELETE /api/vendors/:id` — vendor detail/update/delete
- `GET/POST /api/documents` — document list/create
- `GET/PUT /api/documents/:id` — document detail/update
- `POST /api/documents/:id/submit|approve|reject|request-revision|cancel` — approval actions
- `GET/POST /api/documents/:id/realizations` — realizations
- `GET/POST /api/documents/:id/expenses` — expenses
- `GET /api/audit-logs` — audit log listing

### apiFetch pattern
All procurement pages use `customFetch` from `@workspace/api-client-react` which already parses JSON and throws `ApiError` on failure. The `apiFetch` wrapper just re-throws with `err.message`. Do NOT call `.json()` on the result — it's already parsed.

## Running Migrations

```bash
pnpm --filter @workspace/db run push
```

## Re-seeding

```bash
pnpm --filter @workspace/scripts run seed
```

## TypeScript & Composite Projects

Every package extends `tsconfig.base.json` which sets `composite: true`. The root `tsconfig.json` lists all packages as project references.

## Root Scripts

- `pnpm run build` — runs `typecheck` first, then recursively runs `build` in all packages
- `pnpm run typecheck` — runs `tsc --build --emitDeclarationOnly` using project references
- `pnpm --filter @workspace/api-spec run codegen` — regenerate API client from OpenAPI spec
