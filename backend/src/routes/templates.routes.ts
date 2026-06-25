import { Router } from 'express';
import { authenticate, authorize } from '../middleware/auth';
import {
  getAllFrames, getFrameById, createFrame, updateFrame, deleteFrame, uploadFrameImage,
  getAllBackgrounds, getBackgroundById, createBackground, updateBackground,
  deleteBackground, uploadBackgroundImage,
  getEventFrames, uploadEventFrame, deleteEventFrame,
  downloadTemplateFile,
} from '../controllers/templates.controller';
import multer from 'multer';
import path from 'path';
import fs from 'fs';
 
const router = Router();
 
const framesDir      = path.join(process.cwd(), 'uploads', 'templates', 'frames');
const backgroundsDir = path.join(process.cwd(), 'uploads', 'templates', 'backgrounds');
const eventFramesDir = path.join(process.cwd(), 'uploads', 'events_frames');
[framesDir, backgroundsDir, eventFramesDir].forEach(dir => {
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
});
 
const createStorage = (dest: string) => multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, dest),
  filename: (_req, file, cb) => {
    const uniqueSuffix = Date.now() + '-' + Math.round(Math.random() * 1e9);
    cb(null, file.fieldname + '-' + uniqueSuffix + (path.extname(file.originalname) || '.png'));
  },
});
 
const pngFilter = (_req: any, file: Express.Multer.File, cb: multer.FileFilterCallback) => {
  if (['image/png', 'image/jpeg', 'image/jpg'].includes(file.mimetype)) cb(null, true);
  else cb(new Error('Solo se permiten archivos PNG o JPG'));
};
 
const uploadFrames      = multer({ storage: createStorage(framesDir),      fileFilter: pngFilter, limits: { fileSize: 10 * 1024 * 1024 } });
const uploadBackgrounds = multer({ storage: createStorage(backgroundsDir), fileFilter: pngFilter, limits: { fileSize: 10 * 1024 * 1024 } });
const uploadEventFrames = multer({ storage: createStorage(eventFramesDir), fileFilter: pngFilter, limits: { fileSize: 10 * 1024 * 1024 } });
 
router.use(authenticate);
 
// FRAMES — lectura: todos los del menú; escritura: super + manufacturer ✅
router.get('/frames',                   getAllFrames);
router.get('/frames/:id',               getFrameById);
router.post('/frames',                  authorize('super', 'manufacturer'), createFrame);
router.put('/frames/:id',               authorize('super', 'manufacturer'), updateFrame);
router.delete('/frames/:id',            authorize('super', 'manufacturer'), deleteFrame);
router.post('/frames/:id/image/:imgNum',authorize('super', 'manufacturer'), uploadFrames.single('file'), uploadFrameImage);
 
// BACKGROUNDS — misma lógica que frames ✅
router.get('/backgrounds',              getAllBackgrounds);
router.get('/backgrounds/:id',          getBackgroundById);
router.post('/backgrounds',             authorize('super', 'manufacturer'), createBackground);
router.put('/backgrounds/:id',          authorize('super', 'manufacturer'), updateBackground);
router.delete('/backgrounds/:id',       authorize('super', 'manufacturer'), deleteBackground);
router.post('/backgrounds/:id/image',   authorize('super', 'manufacturer'), uploadBackgrounds.single('file'), uploadBackgroundImage);
 
// EVENT FRAMES — marcos personalizados por evento: super, manufacturer, owner ✅
router.get('/event-frames/:eventId',    getEventFrames);
router.post('/event-frames/:eventId',   authorize('super', 'manufacturer', 'owner'),
  uploadEventFrames.fields([{ name: 'frame', maxCount: 1 }, { name: 'collage', maxCount: 1 }]),
  uploadEventFrame
);
router.delete('/event-frames/:id',      authorize('super', 'manufacturer', 'owner'), deleteEventFrame);
 
// DOWNLOAD — público autenticado
router.get('/download/:type/:filename', downloadTemplateFile);
 
export { router as templatesRouter };