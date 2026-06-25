// c:\Users\Admin\Desktop\Nueva proj\backend\src\routes\booths.routes.ts
import { Router } from "express";
import { authenticate, authorizeLevel } from "../middleware/auth";
import { getBooths, getBoothById } from "../controllers/booths.controller";

const router = Router();
router.get("/",    authenticate, authorizeLevel(4), getBooths);
router.get("/:id", authenticate, authorizeLevel(4), getBoothById);

export { router as boothsRouter };