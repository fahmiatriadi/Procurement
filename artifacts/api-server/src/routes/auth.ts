import { Router } from "express";
import bcrypt from "bcrypt";
import { db, usersTable, rolesTable, tenantsTable } from "@workspace/db";
import { eq } from "drizzle-orm";
import { requireAuth } from "../lib/auth.js";
import {
  LoginBody,
  LoginResponse,
  LogoutResponse,
  GetMeResponse,
} from "@workspace/api-zod";

const router = Router();

router.post("/login", async (req, res) => {
  try {
    const body = LoginBody.parse(req.body);

    const result = await db
      .select({
        id: usersTable.id,
        name: usersTable.name,
        email: usersTable.email,
        phone: usersTable.phone,
        isActive: usersTable.isActive,
        tenantId: usersTable.tenantId,
        roleId: usersTable.roleId,
        passwordHash: usersTable.passwordHash,
        createdAt: usersTable.createdAt,
        updatedAt: usersTable.updatedAt,
        roleId2: rolesTable.id,
        roleName: rolesTable.name,
        roleSlug: rolesTable.slug,
        roleDescription: rolesTable.description,
      })
      .from(usersTable)
      .innerJoin(rolesTable, eq(usersTable.roleId, rolesTable.id))
      .where(eq(usersTable.email, body.email))
      .limit(1);

    const user = result[0];

    if (!user || !user.isActive) {
      res.status(401).json({ error: "Unauthorized", message: "Invalid credentials" });
      return;
    }

    const valid = await bcrypt.compare(body.password, user.passwordHash);
    if (!valid) {
      res.status(401).json({ error: "Unauthorized", message: "Invalid credentials" });
      return;
    }

    let tenant = null;
    if (user.tenantId) {
      const tenantResult = await db
        .select()
        .from(tenantsTable)
        .where(eq(tenantsTable.id, user.tenantId))
        .limit(1);
      tenant = tenantResult[0] ?? null;
    }

    (req.session as any).userId = user.id;

    const responseData = {
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        phone: user.phone ?? null,
        isActive: user.isActive,
        tenantId: user.tenantId ?? null,
        roleId: user.roleId,
        createdAt: user.createdAt.toISOString(),
        updatedAt: user.updatedAt.toISOString(),
        role: {
          id: user.roleId2,
          name: user.roleName,
          slug: user.roleSlug,
          description: user.roleDescription ?? null,
        },
        tenant: tenant
          ? {
              id: tenant.id,
              name: tenant.name,
              code: tenant.code,
              logo: tenant.logo ?? null,
              address: tenant.address ?? null,
              email: tenant.email ?? null,
              phone: tenant.phone ?? null,
              defaultBranchCode: tenant.defaultBranchCode ?? null,
              isActive: tenant.isActive,
              createdAt: tenant.createdAt.toISOString(),
              updatedAt: tenant.updatedAt.toISOString(),
            }
          : null,
      },
      message: "Login successful",
    };

    res.json(responseData);
  } catch (err: any) {
    console.error("Login error:", err);
    res.status(400).json({ error: "Bad Request", message: err.message });
  }
});

router.post("/logout", (req, res) => {
  req.session.destroy(() => {
    res.json({ message: "Logged out successfully" });
  });
});

router.get("/me", requireAuth, async (req, res) => {
  const user = req.user!;
  let tenant = null;
  if (user.tenantId) {
    const tenantResult = await db
      .select()
      .from(tenantsTable)
      .where(eq(tenantsTable.id, user.tenantId))
      .limit(1);
    tenant = tenantResult[0] ?? null;
  }

  res.json({
    id: user.id,
    name: user.name,
    email: user.email,
    phone: user.phone ?? null,
    isActive: user.isActive,
    tenantId: user.tenantId ?? null,
    roleId: user.roleId,
    createdAt: user.createdAt.toISOString(),
    updatedAt: user.updatedAt.toISOString(),
    role: {
      id: user.roleId,
      name: user.roleName,
      slug: user.roleSlug,
      description: null,
    },
    tenant: tenant
      ? {
          id: tenant.id,
          name: tenant.name,
          code: tenant.code,
          logo: tenant.logo ?? null,
          address: tenant.address ?? null,
          email: tenant.email ?? null,
          phone: tenant.phone ?? null,
          defaultBranchCode: tenant.defaultBranchCode ?? null,
          isActive: tenant.isActive,
          createdAt: tenant.createdAt.toISOString(),
          updatedAt: tenant.updatedAt.toISOString(),
        }
      : null,
  });
});

export default router;
