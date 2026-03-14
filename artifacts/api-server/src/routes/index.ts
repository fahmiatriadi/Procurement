import { Router, type IRouter } from "express";
import healthRouter from "./health.js";
import authRouter from "./auth.js";
import passwordResetRouter from "./password-reset.js";
import tenantsRouter from "./tenants.js";
import usersRouter from "./users.js";
import rolesRouter from "./roles.js";
import dashboardRouter from "./dashboard.js";
import storageRouter from "./storage.js";
import tenantProfileRouter from "./tenant-profile.js";
import letterheadsRouter from "./letterheads.js";
import vendorsRouter from "./vendors.js";
import documentsRouter from "./documents.js";
import revisionsRouter from "./revisions.js";
import { realizationsRouter } from "./realizations.js";
import auditLogsRouter from "./audit-logs.js";
import sheetsRouter from "./sheets.js";

const router: IRouter = Router();

router.use(healthRouter);
router.use("/auth", authRouter);
router.use("/auth", passwordResetRouter);
router.use("/tenants", tenantsRouter);
router.use("/users", usersRouter);
router.use("/roles", rolesRouter);
router.use("/dashboard", dashboardRouter);
router.use(storageRouter);
router.use("/settings/profile", tenantProfileRouter);
router.use("/settings/letterheads", letterheadsRouter);
router.use("/vendors", vendorsRouter);
router.use("/documents", documentsRouter);
router.use("/documents/:docId/revisions", revisionsRouter);
router.use("/documents/:id", realizationsRouter);
router.use("/audit-logs", auditLogsRouter);
router.use("/sheets", sheetsRouter);

export default router;
