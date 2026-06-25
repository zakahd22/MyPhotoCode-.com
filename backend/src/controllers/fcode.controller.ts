// src/controllers/fcode.controller.ts
import { Request, Response, NextFunction } from 'express';
import { PrismaClient } from '@prisma/client';

const prisma = new PrismaClient();

// ── Helpers ─────────────────────────────────────────────────────────────────
// ✅ FIX: renombrado a generateRandomCode — había colisión con el controller
// "generateCode" exportado más abajo (mismo nombre = "Duplicate function implementation")
function generateRandomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // sin I, O, 0, 1 para evitar confusiones
  let code = '';
  for (let i = 0; i < 5; i++) {
    code += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return code;
}

function addDays(date: Date, days: number): Date {
  const result = new Date(date);
  result.setDate(result.getDate() + days);
  return result;
}

function formatDateMySQL(d: Date): string {
  return d.toISOString().slice(0, 10);
}

function formatDateTimeMySQL(d: Date): string {
  return d.toISOString().slice(0, 19).replace('T', ' ');
}

// ── GET /api/v2/fcode ─────────────────────────────────────────────────────
// Lista de dongles con F-Code activo + estado de expiración
export async function getFcodeList(req: Request, res: Response, next: NextFunction) {
  try {
    // Dongles que tienen fcode_dongle configurado
    const dongles = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        fd.idDongle,
        fd.startDate,
        fd.allowTest,
        fd.codeAct,
        fd.dateAct,
        fd.idPB,
        fd.codeReset,
        ab.name as boothName,
        ab.serialnumber,
        ab.location,
        r.name as ownerName,
        r.App_email as ownerEmail,
        -- Último registro activo
        fr.id as lastRegId,
        fr.dateEnd as lastDateEnd,
        fr.gracePlays as lastGracePlays,
        fr.code as lastCode,
        fr.puk as lastPuk,
        fr.codeSent,
        fr.pukSent,
        fr.disabled as lastDisabled
      FROM fcode_dongle fd
      LEFT JOIN App_booths ab ON ab.idBooth = fd.idPB
      LEFT JOIN rentals r ON r.id = ab.owner
      LEFT JOIN fcode_reg fr ON fr.idDongle = fd.idDongle
        AND fr.id = (
          SELECT MAX(id) FROM fcode_reg WHERE idDongle = fd.idDongle AND disabled = 0
        )
      ORDER BY fd.idDongle ASC
    `);

    // Calcular estado de expiración
    const now = new Date();
    const data = dongles.map(d => {
      const dateEnd = d.lastDateEnd ? new Date(d.lastDateEnd) : null;
      const daysLeft = dateEnd ? Math.ceil((dateEnd.getTime() - now.getTime()) / 86400000) : null;

      let status: 'active' | 'warning' | 'expired' | 'no-code' = 'no-code';
      if (dateEnd) {
        if (daysLeft! < 0) status = 'expired';
        else if (daysLeft! <= 5) status = 'warning';
        else status = 'active';
      }

      return {
        idDongle: Number(d.idDongle),
        startDate: d.startDate,
        allowTest: Number(d.allowTest),
        codeAct: d.codeAct,
        dateAct: d.dateAct,
        idPB: d.idPB ? Number(d.idPB) : null,
        codeReset: d.codeReset,
        boothName: d.boothName || `Dongle ${d.idDongle}`,
        serialnumber: d.serialnumber,
        location: d.location,
        ownerName: d.ownerName,
        ownerEmail: d.ownerEmail,
        lastReg: d.lastRegId ? {
          id: Number(d.lastRegId),
          dateEnd: d.lastDateEnd,
          gracePlays: d.lastGracePlays,
          code: d.lastCode,
          puk: d.lastPuk,
          codeSent: d.codeSent,
          pukSent: d.pukSent,
          disabled: d.lastDisabled,
        } : null,
        daysLeft,
        status,
      };
    });

    res.json({ success: true, data });
  } catch (err) { next(err); }
}

// ── GET /api/v2/fcode/dongle/:id ──────────────────────────────────────────
// Historial completo de códigos de un dongle
export async function getDongleHistory(req: Request, res: Response, next: NextFunction) {
  try {
    const idDongle = parseInt(req.params.id);
    if (isNaN(idDongle)) {
      res.status(400).json({ success: false, error: 'Invalid dongle id' });
      return; // ✅ FIX: return explícito en línea aparte (antes era "return res.status(...)")
    }

    const [dongleInfo, history] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`
        SELECT fd.*, ab.name as boothName, ab.serialnumber, ab.location, r.name as ownerName
        FROM fcode_dongle fd
        LEFT JOIN App_booths ab ON ab.idBooth = fd.idPB
        LEFT JOIN rentals r ON r.id = ab.owner
        WHERE fd.idDongle = ${idDongle}
        LIMIT 1
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT * FROM fcode_reg
        WHERE idDongle = ${idDongle}
        ORDER BY id DESC
      `),
    ]);

    res.json({
      success: true,
      dongle: dongleInfo[0] || null,
      history: history.map(h => ({
        id: Number(h.id),
        idDongle: Number(h.idDongle),
        dateEnd: h.dateEnd,
        gracePlays: h.gracePlays,
        code: h.code,
        puk: h.puk,
        codeSent: h.codeSent,
        pukSent: h.pukSent,
        disabled: Number(h.disabled),
      })),
    });
  } catch (err) { next(err); }
}

// ── POST /api/v2/fcode/generate ───────────────────────────────────────────
// Generar nuevo código para un dongle
export async function generateCode(req: Request, res: Response, next: NextFunction) {
  try {
    const { idDongle, days, gracePlays, sendEmail } = req.body;

    if (!idDongle || !days || isNaN(parseInt(days))) {
      res.status(400).json({ success: false, error: 'idDongle and days are required' });
      return; // ✅ FIX
    }

    const dongleId = parseInt(idDongle);
    const numDays = parseInt(days);
    const numGrace = gracePlays ? parseInt(gracePlays) : 15;

    // Verificar que el dongle existe en fcode_dongle
    const [existing] = await prisma.$queryRawUnsafe<any[]>(`
      SELECT idDongle FROM fcode_dongle WHERE idDongle = ${dongleId} LIMIT 1
    `);
    if (!existing) {
      res.status(404).json({ success: false, error: 'Dongle not found in fcode system' });
      return; // ✅ FIX
    }

    // Generar código único (evitar duplicados recientes)
    // ✅ FIX: usa el helper renombrado generateRandomCode()
    let code: string;
    let puk: string;
    let attempts = 0;
    do {
      code = generateRandomCode();
      puk = generateRandomCode();
      attempts++;
      // Verificar que no exista en los últimos 100 registros
      const [dup] = await prisma.$queryRawUnsafe<any[]>(`
        SELECT id FROM fcode_reg
        WHERE code = '${code}' OR puk = '${puk}'
        ORDER BY id DESC LIMIT 100
      `);
      if (!dup) break;
    } while (attempts < 10);

    const dateEnd = addDays(new Date(), numDays);
    const now = new Date();

    // Insertar en fcode_reg
    await prisma.$queryRawUnsafe(`
      INSERT INTO fcode_reg (idDongle, dateEnd, gracePlays, code, puk, codeSent, pukSent, disabled)
      VALUES (${dongleId}, '${formatDateMySQL(dateEnd)}', ${numGrace}, '${code}', '${puk}', ${sendEmail ? `'${formatDateTimeMySQL(now)}'` : 'NULL'}, ${sendEmail ? `'${formatDateTimeMySQL(now)}'` : 'NULL'}, 0)
    `);

    // Actualizar fcode_dongle con el código activo
    await prisma.$queryRawUnsafe(`
      UPDATE fcode_dongle
      SET codeAct = '${code}', dateAct = '${formatDateTimeMySQL(now)}'
      WHERE idDongle = ${dongleId}
    `);

    // TODO: Enviar email si sendEmail = true
    // const emailSent = sendEmail ? await sendFcodeEmail(...) : false;

    res.json({
      success: true,
      data: {
        idDongle: dongleId,
        code,
        puk,
        dateEnd: formatDateMySQL(dateEnd),
        gracePlays: numGrace,
        generatedAt: now,
        // emailSent,
      },
    });
  } catch (err) { next(err); }
}

// ── POST /api/v2/fcode/reset ──────────────────────────────────────────────
// Resetear/bloquear un dongle (código de emergencia)
export async function resetDongle(req: Request, res: Response, next: NextFunction) {
  try {
    const { idDongle } = req.body;
    if (!idDongle || isNaN(parseInt(idDongle))) {
      res.status(400).json({ success: false, error: 'idDongle required' });
      return; // ✅ FIX
    }

    const dongleId = parseInt(idDongle);
    const resetCode = generateRandomCode(); // ✅ FIX: helper renombrado

    await prisma.$queryRawUnsafe(`
      UPDATE fcode_dongle
      SET codeReset = '${resetCode}'
      WHERE idDongle = ${dongleId}
    `);

    res.json({ success: true, data: { idDongle: dongleId, codeReset: resetCode } });
  } catch (err) { next(err); }
}

// ── POST /api/v2/fcode/disable ────────────────────────────────────────────
// Deshabilitar un código reciente (si el cliente no pagó)
export async function disableCode(req: Request, res: Response, next: NextFunction) {
  try {
    const { regId } = req.body;
    if (!regId || isNaN(parseInt(regId))) {
      res.status(400).json({ success: false, error: 'regId required' });
      return; // ✅ FIX
    }

    await prisma.$queryRawUnsafe(`
      UPDATE fcode_reg SET disabled = 1 WHERE id = ${parseInt(regId)}
    `);

    res.json({ success: true, message: 'Code disabled' });
  } catch (err) { next(err); }
}

// ── GET /api/v2/fcode/stats ───────────────────────────────────────────────
// Estadísticas: cuántos expiran pronto, etc.
export async function getFcodeStats(req: Request, res: Response, next: NextFunction) {
  try {
    const now = new Date();
    const fiveDays = addDays(now, 5);
    const fiveDaysStr = formatDateMySQL(fiveDays);

    const [totalActive, expiringSoon, expired, noCode] = await Promise.all([
      prisma.$queryRawUnsafe<any[]>(`SELECT COUNT(*) as total FROM fcode_dongle`),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(DISTINCT fr.idDongle) as total
        FROM fcode_reg fr
        WHERE fr.dateEnd <= '${fiveDaysStr}' AND fr.dateEnd >= '${formatDateMySQL(now)}'
          AND fr.disabled = 0
          AND fr.id = (SELECT MAX(id) FROM fcode_reg WHERE idDongle = fr.idDongle AND disabled = 0)
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(DISTINCT fr.idDongle) as total
        FROM fcode_reg fr
        WHERE fr.dateEnd < '${formatDateMySQL(now)}'
          AND fr.disabled = 0
          AND fr.id = (SELECT MAX(id) FROM fcode_reg WHERE idDongle = fr.idDongle AND disabled = 0)
      `),
      prisma.$queryRawUnsafe<any[]>(`
        SELECT COUNT(*) as total FROM fcode_dongle fd
        WHERE NOT EXISTS (
          SELECT 1 FROM fcode_reg fr
          WHERE fr.idDongle = fd.idDongle AND fr.disabled = 0
        )
      `),
    ]);

    res.json({
      success: true,
      stats: {
        totalActive: Number(totalActive[0]?.total ?? 0),
        expiringSoon: Number(expiringSoon[0]?.total ?? 0),
        expired: Number(expired[0]?.total ?? 0),
        noCode: Number(noCode[0]?.total ?? 0),
      },
    });
  } catch (err) { next(err); }
}