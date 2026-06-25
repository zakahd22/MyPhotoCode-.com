// c:\Users\Admin\Desktop\Nueva proj\backend\src\routes\home.routes.ts
import { Router } from "express";
import { authenticate } from "../middleware/auth";
import { getHomeStats } from "../controllers/home.controller";

const router = Router();
router.get("/stats", authenticate, getHomeStats);

export { router as homeRouter };