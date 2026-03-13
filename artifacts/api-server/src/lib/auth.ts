import { Request, Response, NextFunction } from "express";
import { db, usersTable, rolesTable, tenantsTable } from "@workspace/db";
import { eq } from "drizzle-orm";

export interface AuthUser {
  id: number;
  name: string;
  email: string;
  phone: string | null;
  isActive: boolean;
  tenantId: number | null;
  roleId: number;
  roleSlug: string;
  roleName: string;
  createdAt: Date;
  updatedAt: Date;
}

declare module "express-serve-static-core" {
  interface Request {
    user?: AuthUser;
  }
}

export async function requireAuth(req: Request, res: Response, next: NextFunction) {
  const userId = (req.session as any)?.userId;
  if (!userId) {
    res.status(401).json({ error: "Unauthorized", message: "Not authenticated" });
    return;
  }

  const result = await db
    .select({
      id: usersTable.id,
      name: usersTable.name,
      email: usersTable.email,
      phone: usersTable.phone,
      isActive: usersTable.isActive,
      tenantId: usersTable.tenantId,
      roleId: usersTable.roleId,
      roleSlug: rolesTable.slug,
      roleName: rolesTable.name,
      createdAt: usersTable.createdAt,
      updatedAt: usersTable.updatedAt,
    })
    .from(usersTable)
    .innerJoin(rolesTable, eq(usersTable.roleId, rolesTable.id))
    .where(eq(usersTable.id, userId))
    .limit(1);

  const user = result[0];
  if (!user || !user.isActive) {
    res.status(401).json({ error: "Unauthorized", message: "User not found or inactive" });
    return;
  }

  req.user = user;
  next();
}

export function requireRole(...slugs: string[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      res.status(401).json({ error: "Unauthorized" });
      return;
    }
    if (!slugs.includes(req.user.roleSlug)) {
      res.status(403).json({ error: "Forbidden", message: "Insufficient permissions" });
      return;
    }
    next();
  };
}
