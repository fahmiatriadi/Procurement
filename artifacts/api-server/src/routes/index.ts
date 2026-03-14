import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import tenantsRouter from "./tenants.js";
import usersRouter from "./users.js";
import rolesRouter from "./roles.js";
import dashboardRouter from "./dashboard.js";
import storageRouter from "./storage.js";
import tenantProfileRouter from "./tenant-profile.js";
import letterheadsRouter from "./letterheads.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/tenants", tenantsRouter);
router.use("/users", usersRouter);
router.use("/roles", rolesRouter);
router.use("/dashboard", dashboardRouter);
router.use(storageRouter);
router.use("/settings/profile", tenantProfileRouter);
router.use("/settings/letterheads", letterheadsRouter);

export default router;
