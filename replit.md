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
1. **Authentication** — login/logout/session (bcrypt + express-session)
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

## Phase 2 — Procurement Features (Next)

- Vendor management (per-tenant + global vendor master)
- SPK/PO document creation with multi-item support
- Tax handling (PPN + PPh) per item
- Approval workflow
- Realization/actual cost tracking
- PDF generation per tenant
- Excel/CSV export
- Document number sequences (per-tenant)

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
