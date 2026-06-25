// c:\Users\Admin\Desktop\Nueva proj\backend\src\routes\booth.routes.ts
import { Router } from "express";
import { start, play, alive, error, share } from "../controllers/booth.controller";

const router = Router();

// Las maquinas pueden enviar GET o POST segun version de firmware
router.all("/start", start);
router.all("/play",  play);
router.all("/alive", alive);
router.all("/error", error);
router.all("/share", share);

export { router as boothRouter };