import { Router } from 'express';
import { authenticate } from '../middleware/auth';
import { ownerLogin, userLogin, refresh, logout, me, changePassword } from '../controllers/auth.controller';
import { PrismaClient } from '@prisma/client';
import jwt from 'jsonwebtoken';
import { mapUserTypeToRole } from '../utils/jwt';

const router = Router();
const prisma = new PrismaClient();

// ─── AUTH EXISTENTE ─────────────────────────────────────────
router.post('/owner/login',     ownerLogin);
router.post('/login',           userLogin);
router.post('/refresh',         refresh);
router.post('/logout',          authenticate, logout);
router.get('/me',               authenticate, me);
router.post('/change-password', authenticate, changePassword);

// ─── IMPERSONATE — Super Admin actúa como Owner ────────────
router.post('/impersonate', authenticate, async (req, res) => {
  try {
    // ✅ FIX 1: comparación explícita con undefined/null en vez de "!superAdminId",
    // porque 0 es un id válido y JavaScript trata 0 como falsy
    const superAdminId = req.user?.id;
    const { ownerId } = req.body;

    if (superAdminId === undefined || superAdminId === null) {
      res.status(401).json({ success: false, error: { message: 'Unauthorized — no user id' } });
      return;
    }

    if (!ownerId) {
      res.status(400).json({ success: false, error: { message: 'ownerId is required' } });
      return;
    }

    // ✅ FIX 2: el rol ya viene en el JWT (req.user.role) — no hace falta
    // consultar una tabla "users" que no existe en el esquema real.
    // El middleware authenticate ya verificó el token y puso el role ahí.
    if (req.user?.role !== 'super') {
      res.status(403).json({
        success: false,
        error: { message: 'Only Super Admin can impersonate' }
      });
      return;
    }

    // ✅ FIX 3: tabla real es "rentals" (con 's'), y el owner se identifica
    // por su id en rentals — no existe una tabla "users" ni "rental" sin 's".
    // Para saber su rol, cruzamos con cld_login (igual que en owners.controller.ts)
    // ✅ FIX 5: rentals.username usa collation latin1_german2_ci,
    // cld_login.username usa latin1_general_ci — MySQL no permite comparar
    // directamente strings con collations distintas en un JOIN.
    // Forzamos ambos lados a la misma collation con CONVERT(...).
    const owners = await prisma.$queryRawUnsafe<any[]>(`
      SELECT
        r.id,
        r.username,
        r.name AS rental_name,
        cl.userType
      FROM rentals r
      LEFT JOIN cld_login cl
        ON CONVERT(cl.username USING latin1) COLLATE latin1_general_ci
         = CONVERT(r.username USING latin1) COLLATE latin1_general_ci
      WHERE r.id = ${Number(ownerId)}
      LIMIT 1
    `);

    if (!owners.length) {
      res.status(404).json({
        success: false,
        error: { message: 'Owner not found' }
      });
      return;
    }

    const owner = owners[0];
    const ownerRole = mapUserTypeToRole(owner.userType);

    if (ownerRole !== 'owner') {
      res.status(400).json({
        success: false,
        error: { message: 'Can only impersonate owners' }
      });
      return;
    }

    // ✅ FIX 4: payload consistente con el resto del sistema —
    // id = rentals.id (igual que en un login normal de owner)
    const accessToken = jwt.sign(
      { id: Number(owner.id), username: owner.username, role: ownerRole, type: 'impersonated' },
      process.env.JWT_SECRET!,
      { expiresIn: '8h' }
    );

    const refreshToken = jwt.sign(
      { id: Number(owner.id), username: owner.username, role: ownerRole, type: 'refresh' },
      process.env.JWT_SECRET!,
      { expiresIn: '7d' }
    );

    const session = {
      id:       Number(owner.id),
      username: owner.username,
      role:     ownerRole,
      rental:   { id: Number(owner.id), name: owner.rental_name },
    };

    res.json({
      success: true,
      data: { accessToken, refreshToken, session },
    });

  } catch (err) {
    console.error('[Auth/Impersonate] Error:', err);
    res.status(500).json({
      success: false,
      error: { message: 'Internal error' }
    });
  }
});

export { router as authRouter };