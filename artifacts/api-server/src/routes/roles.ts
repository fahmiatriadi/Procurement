import { Router } from "express";
import { db, rolesTable } from "@workspace/db";
import { requireAuth } from "../lib/auth.js";

const router = Router();

router.use(requireAuth);

router.get("/", async (req, res) => {
  const roles = await db.select().from(rolesTable).orderBy(rolesTable.id);
  res.json(
    roles.map((r) => ({
      id: r.id,
      name: r.name,
      slug: r.slug,
      description: r.description ?? null,
    }))
  );
});

export default router;
