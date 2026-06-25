// c:\Users\Admin\Desktop\Nueva proj\backend\src\routes\index.ts
import { Router } from "express";
import { authRouter }    from "./auth.routes";
import { boothRouter }   from "./booth.routes";
import { homeRouter }    from "./home.routes";
import { ownersRouter }  from "./owners.routes";
import { boothsRouter }  from "./booths.routes";
import { donglesRouter } from "./dongles.routes";
import photosRouter      from "./photo.routes";   
import eventRouter       from "./events.routes";  
import emailsRouter from './emails.routes';
import { componentsRouter } from './components.routes';
import { incidentsRouter } from './incidents.routes';
import { devAlertsRouter } from './devAlerts.routes';
import { manualsRouter } from './manuals.routes';
import { templatesRouter } from './templates.routes';
import { auditsRouter } from './audits.routes';
import { fcodeRouter } from './fcode.routes';
import { upgradesRouter } from './upgrades.routes';
import { finishPbRouter } from "./finishpb.routes";
import { productionRouter } from './production.routes';





const router = Router();
router.get("/status", (_req, res) => { res.json({ success: true, version: "2.0.0" }); });
router.use("/auth",        authRouter);
router.use("/booths",      boothRouter);
router.use("/home",        homeRouter);
router.use("/owners",      ownersRouter);
router.use("/photobooths", boothsRouter);
router.use("/dongles",     donglesRouter);
router.use("/photos",      photosRouter);
router.use("/events",      eventRouter);
router.use("/emails",      emailsRouter);
router.use('/components', componentsRouter);
router.use('/incidents', incidentsRouter);
router.use('/dev-alerts', devAlertsRouter);
router.use('/manuals', manualsRouter);
router.use('/templates', templatesRouter);
router.use('/audits', auditsRouter);
router.use('/fcode', fcodeRouter);
router.use('/upgrades', upgradesRouter);
router.use("/finishpb", finishPbRouter);
router.use('/productions', productionRouter);





export { router as apiRouter };