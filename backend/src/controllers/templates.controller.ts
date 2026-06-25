// src/controllers/templates.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';
import path from 'path';
import fs from 'fs';

const prisma = new PrismaClient();

const BASE_URL = process.env.TEMPLATES_BASE_URL || '';
const FRAMES_DIR = path.join(process.cwd(), 'uploads', 'templates', 'frames');
const BACKGROUNDS_DIR = path.join(process.cwd(), 'uploads', 'templates', 'backgrounds');
const EVENT_FRAMES_DIR = path.join(process.cwd(), 'uploads', 'events_frames');

function fileUrl(type: string, filename: string): string {
  return `${BASE_URL}/api/v2/templates/download/${type}/${filename}`;
}

// ═══════════════════════════════════════════════════════════
// FRAMES (Catalogo)
// ═══════════════════════════════════════════════════════════

export async function getAllFrames(req: Request, res: Response, next: NextFunction) {
  try {
    const frames = await prisma.$queryRawUnsafe<any[]>(`SELECT * FROM frames ORDER BY ord ASC, id ASC`);
    res.json({
      success: true,
      frames: frames.map(f => ({
        id: Number(f.id),
        title: f.title,
        img1: f.img1 ? fileUrl('frames', String(f.img1)) : null,
        img2: f.img2 ? fileUrl('frames', String(f.img2)) : null,
        img3: f.img3 ? fileUrl('frames', String(f.img3)) : null,
        img4: f.img4 ? fileUrl('frames', String(f.img4)) : null,
        ord: Number(f.ord),
        numPacks: Number(f.num_packs),
      }))
    });
  } catch (err) { next(err); }
}

export async function getFrameById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid frame id' });

    const rows = await prisma.$queryRawUnsafe<any[]>(`SELECT * FROM frames WHERE id = ${id} LIMIT 1`);
    if (!rows.length) return res.status(404).json({ success: false, error: 'Frame not found' });

    const f = rows[0];
    res.json({
      success: true,
      frame: {
        id: Number(f.id),
        title: f.title,
        img1: f.img1 ? fileUrl('frames', String(f.img1)) : null,
        img2: f.img2 ? fileUrl('frames', String(f.img2)) : null,
        img3: f.img3 ? fileUrl('frames', String(f.img3)) : null,
        img4: f.img4 ? fileUrl('frames', String(f.img4)) : null,
        ord: Number(f.ord),
        numPacks: Number(f.num_packs),
      }
    });
  } catch (err) { next(err); }
}

export async function createFrame(req: Request, res: Response, next: NextFunction) {
  try {
    const { title, ord, numPacks } = req.body;
    if (!title?.trim()) return res.status(400).json({ success: false, error: 'Title is required' });

    await prisma.$queryRawUnsafe<any>(`
      INSERT INTO frames (title, ord, num_packs) 
      VALUES ('${title.trim().replace(/'/g, "\\'")}', ${ord ?? -1}, ${numPacks ?? 1})
    `);

    const newFrame = await prisma.$queryRawUnsafe<any[]>(`
      SELECT * FROM frames WHERE title = '${title.trim().replace(/'/g, "\\'")}' ORDER BY id DESC LIMIT 1
    `);

    res.status(201).json({ success: true, frame: newFrame[0] });
  } catch (err) { next(err); }
}

export async function updateFrame(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid frame id' });

    const { title, ord, numPacks } = req.body;
    const updates: string[] = [];
    if (title !== undefined) updates.push(`title = '${title.trim().replace(/'/g, "\\'")}'`);
    if (ord !== undefined) updates.push(`ord = ${ord}`);
    if (numPacks !== undefined) updates.push(`num_packs = ${numPacks}`);

    if (updates.length > 0) {
      await prisma.$queryRawUnsafe(`UPDATE frames SET ${updates.join(', ')} WHERE id = ${id}`);
    }

    res.json({ success: true, message: 'Frame updated' });
  } catch (err) { next(err); }
}

export async function deleteFrame(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid frame id' });

    const frame = await prisma.$queryRawUnsafe<any[]>(`SELECT img1, img2, img3, img4 FROM frames WHERE id = ${id} LIMIT 1`);
    if (frame.length) {
      ['img1', 'img2', 'img3', 'img4'].forEach(field => {
        if (frame[0][field]) {
          const fp = path.join(FRAMES_DIR, String(frame[0][field]));
          if (fs.existsSync(fp)) fs.unlinkSync(fp);
        }
      });
    }

    await prisma.$queryRawUnsafe(`DELETE FROM frames WHERE id = ${id}`);
    res.json({ success: true, message: 'Frame deleted' });
  } catch (err) { next(err); }
}

export async function uploadFrameImage(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    const imgNum = parseInt(req.params.imgNum);
    if (isNaN(id) || isNaN(imgNum) || imgNum < 1 || imgNum > 4) {
      return res.status(400).json({ success: false, error: 'Invalid frame id or img number' });
    }

    const file = req.file;
    if (!file) return res.status(400).json({ success: false, error: 'No file uploaded' });

    const old = await prisma.$queryRawUnsafe<any[]>(`SELECT img${imgNum} as oldImg FROM frames WHERE id = ${id} LIMIT 1`);
    if (old.length && old[0].oldImg) {
      const oldPath = path.join(FRAMES_DIR, String(old[0].oldImg));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    await prisma.$queryRawUnsafe(`UPDATE frames SET img${imgNum} = '${file.filename}' WHERE id = ${id}`);

    res.json({ success: true, url: fileUrl('frames', file.filename) });
  } catch (err) { next(err); }
}

// ═══════════════════════════════════════════════════════════
// EVENT BACKGROUNDS
// ═══════════════════════════════════════════════════════════

export async function getAllBackgrounds(req: Request, res: Response, next: NextFunction) {
  try {
    const rows = await prisma.$queryRawUnsafe<any[]>(`SELECT * FROM event_backgrounds ORDER BY id DESC`);
    res.json({
      success: true,
      backgrounds: rows.map(b => ({
        id: Number(b.id),
        title: b.title,
        imageUrl: b.image_url ? fileUrl('backgrounds', b.image_url) : null,
        alignX: b.align_x,
        alignY: b.align_y,
        color: b.color,
        repeat: b.repeat,
        rentalId: Number(b.rental_id),
      }))
    });
  } catch (err) { next(err); }
}

export async function getBackgroundById(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid background id' });

    const rows = await prisma.$queryRawUnsafe<any[]>(`SELECT * FROM event_backgrounds WHERE id = ${id} LIMIT 1`);
    if (!rows.length) return res.status(404).json({ success: false, error: 'Background not found' });

    const b = rows[0];
    res.json({
      success: true,
      background: {
        id: Number(b.id),
        title: b.title,
        imageUrl: b.image_url ? fileUrl('backgrounds', b.image_url) : null,
        alignX: b.align_x,
        alignY: b.align_y,
        color: b.color,
        repeat: b.repeat,
        rentalId: Number(b.rental_id),
      }
    });
  } catch (err) { next(err); }
}

export async function createBackground(req: Request, res: Response, next: NextFunction) {
  try {
    const { title, alignX, alignY, color, repeat, rentalId } = req.body;
    if (!title?.trim()) return res.status(400).json({ success: false, error: 'Title is required' });

    await prisma.$queryRawUnsafe(`
      INSERT INTO event_backgrounds (title, align_x, align_y, color, \`repeat\`, rental_id)
      VALUES ('${title.trim().replace(/'/g, "\\'")}', '${alignX || 'center'}', '${alignY || 'center'}', '${color || 'ffffff'}', '${repeat || 'no-repeat'}', ${rentalId ?? 0})
    `);

    const newBg = await prisma.$queryRawUnsafe<any[]>(`
      SELECT * FROM event_backgrounds WHERE title = '${title.trim().replace(/'/g, "\\'")}' ORDER BY id DESC LIMIT 1
    `);

    res.status(201).json({ success: true, background: newBg[0] });
  } catch (err) { next(err); }
}

export async function updateBackground(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid background id' });

    const { title, alignX, alignY, color, repeat, rentalId } = req.body;
    const updates: string[] = [];
    if (title !== undefined) updates.push(`title = '${title.trim().replace(/'/g, "\\'")}'`);
    if (alignX !== undefined) updates.push(`align_x = '${alignX}'`);
    if (alignY !== undefined) updates.push(`align_y = '${alignY}'`);
    if (color !== undefined) updates.push(`color = '${color}'`);
    if (repeat !== undefined) updates.push(`\`repeat\` = '${repeat}'`);
    if (rentalId !== undefined) updates.push(`rental_id = ${rentalId}`);

    if (updates.length > 0) {
      await prisma.$queryRawUnsafe(`UPDATE event_backgrounds SET ${updates.join(', ')} WHERE id = ${id}`);
    }

    res.json({ success: true, message: 'Background updated' });
  } catch (err) { next(err); }
}

export async function deleteBackground(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid background id' });

    const bg = await prisma.$queryRawUnsafe<any[]>(`SELECT image_url FROM event_backgrounds WHERE id = ${id} LIMIT 1`);
    if (bg.length && bg[0].image_url) {
      const fp = path.join(BACKGROUNDS_DIR, String(bg[0].image_url));
      if (fs.existsSync(fp)) fs.unlinkSync(fp);
    }

    await prisma.$queryRawUnsafe(`DELETE FROM event_backgrounds WHERE id = ${id}`);
    res.json({ success: true, message: 'Background deleted' });
  } catch (err) { next(err); }
}

export async function uploadBackgroundImage(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid background id' });

    const file = req.file;
    if (!file) return res.status(400).json({ success: false, error: 'No file uploaded' });

    const old = await prisma.$queryRawUnsafe<any[]>(`SELECT image_url as oldImg FROM event_backgrounds WHERE id = ${id} LIMIT 1`);
    if (old.length && old[0].oldImg) {
      const oldPath = path.join(BACKGROUNDS_DIR, String(old[0].oldImg));
      if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
    }

    await prisma.$queryRawUnsafe(`UPDATE event_backgrounds SET image_url = '${file.filename}' WHERE id = ${id}`);

    res.json({ success: true, url: fileUrl('backgrounds', file.filename) });
  } catch (err) { next(err); }
}

// ═══════════════════════════════════════════════════════════
// EVENT FRAMES (Marcos especificos de evento)
// ═══════════════════════════════════════════════════════════

export async function getEventFrames(req: Request, res: Response, next: NextFunction) {
  try {
    const eventId = req.params.eventId;
    if (!eventId) return res.status(400).json({ success: false, error: 'Event id required' });

    const rows = await prisma.$queryRawUnsafe<any[]>(`
      SELECT * FROM event_frame WHERE id_event = '${eventId.replace(/'/g, "\\'")}' LIMIT 1
    `);

    if (!rows.length) {
      return res.json({ success: true, eventFrame: null });
    }

    const ef = rows[0];
    res.json({
      success: true,
      eventFrame: {
        id: Number(ef.id),
        eventId: ef.id_event,
        frame: ef.frame ? fileUrl('events_frames', ef.frame) : null,
        collage: ef.collage ? fileUrl('events_frames', ef.collage) : null,
      }
    });
  } catch (err) { next(err); }
}

export async function uploadEventFrame(req: Request, res: Response, next: NextFunction) {
  try {
    const eventId = req.params.eventId;
    if (!eventId) return res.status(400).json({ success: false, error: 'Event id required' });

    const files = req.files as { [fieldname: string]: Express.Multer.File[] };
    const frameFile = files?.frame?.[0];
    const collageFile = files?.collage?.[0];

    if (!frameFile && !collageFile) {
      return res.status(400).json({ success: false, error: 'No files uploaded' });
    }

    const existing = await prisma.$queryRawUnsafe<any[]>(`
      SELECT frame, collage FROM event_frame WHERE id_event = '${eventId.replace(/'/g, "\\'")}' LIMIT 1
    `);

    if (existing.length) {
      if (frameFile && existing[0].frame) {
        const oldPath = path.join(EVENT_FRAMES_DIR, String(existing[0].frame));
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
      if (collageFile && existing[0].collage) {
        const oldPath = path.join(EVENT_FRAMES_DIR, String(existing[0].collage));
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
    }

    const frameVal = frameFile ? `'${frameFile.filename}'` : (existing.length ? `frame` : 'NULL');
    const collageVal = collageFile ? `'${collageFile.filename}'` : (existing.length ? `collage` : 'NULL');

    if (existing.length) {
      const updates: string[] = [];
      if (frameFile) updates.push(`frame = '${frameFile.filename}'`);
      if (collageFile) updates.push(`collage = '${collageFile.filename}'`);
      await prisma.$queryRawUnsafe(`
        UPDATE event_frame SET ${updates.join(', ')} WHERE id_event = '${eventId.replace(/'/g, "\\'")}'
      `);
    } else {
      await prisma.$queryRawUnsafe(`
        INSERT INTO event_frame (id_event, frame, collage)
        VALUES ('${eventId.replace(/'/g, "\\'")}', ${frameVal}, ${collageVal})
      `);
    }

    res.json({
      success: true,
      frame: frameFile ? fileUrl('events_frames', frameFile.filename) : null,
      collage: collageFile ? fileUrl('events_frames', collageFile.filename) : null,
    });
  } catch (err) { next(err); }
}

export async function deleteEventFrame(req: Request, res: Response, next: NextFunction) {
  try {
    const id = parseInt(req.params.id);
    if (isNaN(id)) return res.status(400).json({ success: false, error: 'Invalid event frame id' });

    const ef = await prisma.$queryRawUnsafe<any[]>(`SELECT frame, collage FROM event_frame WHERE id = ${id} LIMIT 1`);
    if (ef.length) {
      if (ef[0].frame) {
        const fp = path.join(EVENT_FRAMES_DIR, String(ef[0].frame));
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      }
      if (ef[0].collage) {
        const fp = path.join(EVENT_FRAMES_DIR, String(ef[0].collage));
        if (fs.existsSync(fp)) fs.unlinkSync(fp);
      }
    }

    await prisma.$queryRawUnsafe(`DELETE FROM event_frame WHERE id = ${id}`);
    res.json({ success: true, message: 'Event frame deleted' });
  } catch (err) { next(err); }
}

// ═══════════════════════════════════════════════════════════
// DOWNLOAD
// ═══════════════════════════════════════════════════════════

export async function downloadTemplateFile(req: Request, res: Response, next: NextFunction) {
  try {
    const type = req.params.type;
    const filename = req.params.filename;

    if (!filename || filename.includes('..')) {
      return res.status(400).json({ success: false, error: 'Invalid filename' });
    }

    let dir: string;
    switch (type) {
      case 'frames': dir = FRAMES_DIR; break;
      case 'backgrounds': dir = BACKGROUNDS_DIR; break;
      case 'events_frames': dir = EVENT_FRAMES_DIR; break;
      default: return res.status(400).json({ success: false, error: 'Invalid type' });
    }

    const filePath = path.join(dir, filename);
    if (!fs.existsSync(filePath)) {
      return res.status(404).json({ success: false, error: 'File not found' });
    }

    res.sendFile(filePath);
  } catch (err) { next(err); }
}