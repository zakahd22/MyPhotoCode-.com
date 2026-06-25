//owners.controller.ts 
import { Request, Response } from 'express';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { signAccessToken, mapUserTypeToRole } from '../utils/jwt';

// Serializar BigInt como número globalmente
(BigInt.prototype as any).toJSON = function () { return Number(this); };

const prisma = new PrismaClient();

// ✅ NUEVO: helper de control de acceso por rol
// Devuelve el id que el usuario PUEDE consultar, o null si no tiene permiso
function resolveAllowedOwnerId(req: Request, requestedId: number): number | null {
  const user = (req as any).user;
  if (!user || !user.role) return null;

  const role = user.role.toLowerCase();

  // Super, distributor y consultant pueden ver cualquier owner
  // (distributor en teoría debería verse limitado a sus propios owners,
  //  pero eso requiere columna CLD_DistributorId — lo dejamos para cuando
  //  trabajemos el rol distributor específicamente)
  if (role === 'super' || role === 'consultant' || role === 'distributor') {
    return requestedId;
  }

  // Owner SOLO puede ver su propio id — nunca otro
  if (role === 'owner') {
    return user.id === requestedId ? requestedId : null;
  }

  // Cualquier otro rol (customer, manufacturer, etc.) no tiene acceso a /owners
  return null;
}

// ✅ NUEVO: helper para acciones administrativas (ban, reset password,
// impersonate, assign/unassign booth) — SOLO super y distributor pueden ejecutarlas,
// owner nunca, ni siquiera sobre sí mismo (evita que se "active" a sí mismo tras un ban)
function isAdminAction(req: Request): boolean {
  const user = (req as any).user;
  if (!user || !user.role) return false;
  const role = user.role.toLowerCase();
  return role === 'super' || role === 'distributor';
}

// ─── LIST owners with pagination + search ────────────────────────────────────
export const getOwners = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    const role = user?.role?.toLowerCase();

    // ✅ FIX: owner nunca debería pedir una "lista" — solo tiene un perfil propio.
    // Si owner llega aquí, lo redirigimos a su propio detalle vía getOwnerById
    // en la ruta (esto lo controlamos en owners.routes.ts), pero por defensa
    // en profundidad, si entra de todos modos, le devolvemos solo su propia fila.
    if (role === 'owner') {
      const owner = await prisma.rentals.findUnique({
        where: { id: BigInt(user.id) },
        select: {
          id: true, code: true, name: true, username: true,
          App_email: true, CLD_DistributorId: true,
        },
      });
      res.json({
        data: owner ? [{ ...owner, id: Number(owner.id), boothCount: 0, banned: null }] : [],
        total: owner ? 1 : 0,
        page: 1,
        limit: 1,
        pages: 1,
      });
      return;
    }

    // customer u otros roles no contemplados: sin acceso
    if (role !== 'super' && role !== 'consultant' && role !== 'distributor') {
      res.status(403).json({ error: 'No access to owners list' });
      return;
    }

    const page   = parseInt(req.query.page  as string) || 1;
    const limit  = parseInt(req.query.limit as string) || 20;
    const search = (req.query.search as string)        || '';
    const skip   = (page - 1) * limit;

    const where: any = search
      ? {
          OR: [
            { name:      { contains: search } },
            { username:  { contains: search } },
            { App_email: { contains: search } },
            { code:      { contains: search } },
          ],
        }
      : {};

    // ✅ FIX: distributor solo ve los owners que él gestiona
    if (role === 'distributor') {
      where.CLD_DistributorId = user.id;
    }

    const [owners, total] = await Promise.all([
      prisma.rentals.findMany({
        where,
        skip,
        take: limit,
        orderBy: { name: 'asc' },
        select: {
          id:                true,
          code:              true,
          name:              true,
          username:          true,
          App_email:         true,
          CLD_DistributorId: true,
        },
      }),
      prisma.rentals.count({ where }),
    ]);

    const ownerIds  = owners.map(o => Number(o.id));
    const usernames = owners.map(o => o.username);

    const [boothCounts, loginData] = await Promise.all([
      prisma.app_booths.groupBy({
        by: ['owner'],
        where: { owner: { in: ownerIds } },
        _count: { idBooth: true },
      }),
      prisma.cld_login.findMany({
        where: { username: { in: usernames } },
        select: { username: true, banned: true },
      }),
    ]);

    const boothMap = Object.fromEntries(boothCounts.map(b => [b.owner, b._count.idBooth]));
    const loginMap = Object.fromEntries(loginData.map(l => [l.username, l.banned]));

    const result = owners.map(o => ({
      ...o,
      id:         Number(o.id),
      boothCount: boothMap[Number(o.id)] || 0,
      banned:     loginMap[o.username]   ?? null,
    }));

    res.json({ data: result, total, page, limit, pages: Math.ceil(total / limit) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching owners' });
  }
};

// ─── OWNER DETAIL ─────────────────────────────────────────────────────────────
export const getOwnerById = async (req: Request, res: Response) => {
  try {
    const requestedId = parseInt(req.params.id);

    // ✅ FIX: verificar que el usuario tiene permiso para ver este id concreto
    const allowedId = resolveAllowedOwnerId(req, requestedId);
    if (allowedId === null) {
      res.status(403).json({ error: 'No access to this owner' });
      return;
    }

    const owner = await prisma.rentals.findUnique({ where: { id: BigInt(allowedId) } });
    if (!owner) { res.status(404).json({ error: 'Owner not found' }); return; }

    // ✅ NUEVO: cargar direcciones del owner
    const addresses = await prisma.app_owneraddress.findMany({
      where: { idOwner: allowedId },
      orderBy: { preference: 'asc' },
    });

    const [booths, loginData] = await Promise.all([
      prisma.app_booths.findMany({
        where: { owner: allowedId },
        select: {
          idBooth:      true,
          name:         true,
          location:     true,
          lastConn:     true,
          CLD_Status:   true,
          estat:        true,
          serialnumber: true,
        },
        orderBy: { name: 'asc' },
      }),
      prisma.cld_login.findUnique({
        where: { username: owner.username },
        select: { username: true, banned: true, userType: true },
      }),
    ]);

    const tenMinutesAgo    = new Date(Date.now() - 10 * 60 * 1000);
    const boothsWithStatus = booths.map(b => ({
      ...b,
      online: b.lastConn ? new Date(b.lastConn) > tenMinutesAgo : false,
    }));

    res.json({
      owner:  { ...owner, id: Number(owner.id) },
      addresses: addresses.map(a => ({ ...a, id: Number(a.id) })),
      login:  loginData,
      booths: boothsWithStatus,
      stats: {
        totalBooths:  booths.length,
        onlineBooths: boothsWithStatus.filter(b => b.online).length,
      },
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching owner' });
  }
};

// ════════════════════════════════════════════════════════════════════════════
// ✅ NUEVO: UPDATE OWNER — Owner solo puede editar su propio perfil
// Super/Distributor pueden editar cualquier owner
// ════════════════════════════════════════════════════════════════════════════
export const updateOwner = async (req: Request, res: Response) => {
  try {
    const requestedId = parseInt(req.params.id);
    const user = (req as any).user;
    const role = user?.role?.toLowerCase();

    if (!user || !role) {
      res.status(401).json({ error: 'Not authenticated' });
      return;
    }

    // Owner SOLO puede editar su propio id
    if (role === 'owner' && user.id !== requestedId) {
      res.status(403).json({ error: 'You can only edit your own profile' });
      return;
    }

    // Solo super, distributor y owner pueden llegar aquí
    if (role !== 'super' && role !== 'distributor' && role !== 'owner') {
      res.status(403).json({ error: 'No permission to edit owner' });
      return;
    }

    const {
      name,
      App_email,
      address,
      city,
      state,
      code,
      country,
      CLD_companyName,
      CLD_contactName,
      CLD_phone,
    } = req.body;

    // Validar que al menos hay algo que actualizar
    const hasRentalData = name !== undefined || App_email !== undefined;
    const hasAddressData = address !== undefined || city !== undefined ||
      state !== undefined || code !== undefined || country !== undefined ||
      CLD_companyName !== undefined || CLD_contactName !== undefined ||
      CLD_phone !== undefined;

    if (!hasRentalData && !hasAddressData) {
      res.status(400).json({ error: 'No data provided to update' });
      return;
    }

    // Actualizar rentals (nombre y email)
    let updatedOwner: any = null;
    if (hasRentalData) {
      const rentalData: any = {};
      if (name !== undefined) rentalData.name = name;
      if (App_email !== undefined) rentalData.App_email = App_email;

      updatedOwner = await prisma.rentals.update({
        where: { id: BigInt(requestedId) },
        data: rentalData,
      });
    }

    // Actualizar o crear dirección
    let updatedAddress: any = null;
    if (hasAddressData) {
      // Buscar si ya tiene una dirección principal (preference = 0)
      const existingAddress = await prisma.app_owneraddress.findFirst({
        where: { idOwner: requestedId, preference: 0 },
      });

      const addressData: any = {};
      if (address !== undefined) addressData.address = address;
      if (city !== undefined) addressData.city = city;
      if (state !== undefined) addressData.state = state;
      if (code !== undefined) addressData.code = code;
      if (country !== undefined) addressData.country = country;
      if (CLD_companyName !== undefined) addressData.CLD_companyName = CLD_companyName;
      if (CLD_contactName !== undefined) addressData.CLD_contactName = CLD_contactName;
      if (CLD_phone !== undefined) addressData.CLD_phone = CLD_phone;

      if (existingAddress) {
        // Actualizar dirección existente
        updatedAddress = await prisma.app_owneraddress.update({
          where: { id: existingAddress.id },
          data: addressData,
        });
      } else {
        // Crear nueva dirección
        updatedAddress = await prisma.app_owneraddress.create({
          data: {
            idOwner: requestedId,
            preference: 0,
            ...addressData,
          },
        });
      }
    }

    res.json({
      success: true,
      owner: updatedOwner ? { ...updatedOwner, id: Number(updatedOwner.id) } : null,
      address: updatedAddress ? { ...updatedAddress, id: Number(updatedAddress.id) } : null,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error updating owner' });
  }
};

// ─── TOGGLE BAN (activate / suspend) ─────────────────────────────────────────
// ✅ FIX: solo super/distributor — owner nunca puede banear/activar (ni a sí mismo)
export const toggleBan = async (req: Request, res: Response) => {
  try {
    if (!isAdminAction(req)) {
      res.status(403).json({ error: 'No permission to perform this action' });
      return;
    }

    const id = parseInt(req.params.id);

    const owner = await prisma.rentals.findUnique({
      where:  { id: BigInt(id) },
      select: { username: true },
    });
    if (!owner) { res.status(404).json({ error: 'Owner not found' }); return; }

    const login = await prisma.cld_login.findUnique({
      where: { username: owner.username },
    });
    if (!login) { res.status(404).json({ error: 'Login not found' }); return; }

    const newBanned = login.banned === 0 ? 1 : 0;

    await prisma.cld_login.update({
      where: { username: owner.username },
      data:  { banned: newBanned },
    });

    res.json({ success: true, banned: newBanned });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error toggling ban' });
  }
};

// ─── RESET PASSWORD ───────────────────────────────────────────────────────────
// ✅ FIX: solo super/distributor pueden resetear la password de OTRO owner.
// Si un owner quiere cambiar su PROPIA password, debe usar /auth/change-password,
// no este endpoint administrativo.
export const resetPassword = async (req: Request, res: Response) => {
  try {
    if (!isAdminAction(req)) {
      res.status(403).json({ error: 'No permission to perform this action' });
      return;
    }

    const id              = parseInt(req.params.id);
    const { newPassword } = req.body;

    if (!newPassword || newPassword.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters' });
      return;
    }

    const owner = await prisma.rentals.findUnique({
      where:  { id: BigInt(id) },
      select: { username: true },
    });
    if (!owner) { res.status(404).json({ error: 'Owner not found' }); return; }

    const hashed = await bcrypt.hash(newPassword, 10);

    await prisma.cld_login.update({
      where: { username: owner.username },
      data:  { password: hashed },
    });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error resetting password' });
  }
};

// ─── IMPERSONATION — generate token as this owner ────────────────────────────
// ✅ FIX: solo super puede impersonar (distributor NO debería poder "convertirse"
// en owner aunque sea el suyo — es una acción demasiado sensible para delegar)
export const impersonateOwner = async (req: Request, res: Response) => {
  try {
    const user = (req as any).user;
    if (!user || user.role?.toLowerCase() !== 'super') {
      res.status(403).json({ error: 'Only super admin can impersonate' });
      return;
    }

    const id = parseInt(req.params.id);

    const owner = await prisma.rentals.findUnique({
      where:  { id: BigInt(id) },
      select: { username: true, name: true },
    });
    if (!owner) { res.status(404).json({ error: 'Owner not found' }); return; }

    const login = await prisma.cld_login.findUnique({
      where: { username: owner.username },
    });
    if (!login) { res.status(404).json({ error: 'Login not found' }); return; }

    const token = signAccessToken({
      id:       login.id_user,
      username: login.username,
      role:     mapUserTypeToRole(4),
    });

    res.json({ success: true, token, ownerName: owner.name });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error impersonating owner' });
  }
};

// ─── ASSIGN BOOTH to owner ────────────────────────────────────────────────────
// ✅ FIX: solo super/distributor — owner no puede auto-asignarse cabinas
export const assignBooth = async (req: Request, res: Response) => {
  try {
    if (!isAdminAction(req)) {
      res.status(403).json({ error: 'No permission to perform this action' });
      return;
    }

    const ownerId     = parseInt(req.params.id);
    const { idBooth } = req.body;

    if (!idBooth) { res.status(400).json({ error: 'idBooth required' }); return; }

    await prisma.app_booths.update({
      where: { idBooth: parseInt(idBooth) },
      data:  { owner: ownerId },
    });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error assigning booth' });
  }
};

// ─── UNASSIGN BOOTH from owner ────────────────────────────────────────────────
// ✅ FIX: solo super/distributor
export const unassignBooth = async (req: Request, res: Response) => {
  try {
    if (!isAdminAction(req)) {
      res.status(403).json({ error: 'No permission to perform this action' });
      return;
    }

    const { idBooth } = req.params;

    await prisma.app_booths.update({
      where: { idBooth: parseInt(idBooth) },
      data:  { owner: 0 },
    });

    res.json({ success: true });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error unassigning booth' });
  }
};

// ─── OWNER PERFORMANCE STATS ──────────────────────────────────────────────────
export const getOwnerStats = async (req: Request, res: Response) => {
  try {
    const requestedId = parseInt(req.params.id);

    // ✅ FIX: mismo control de acceso que getOwnerById
    const allowedId = resolveAllowedOwnerId(req, requestedId);
    if (allowedId === null) {
      res.status(403).json({ error: 'No access to this owner' });
      return;
    }

    const booths = await prisma.app_booths.findMany({
      where:  { owner: allowedId },
      select: { idBooth: true },
    });

    const boothIds = booths.map(b => b.idBooth);

    if (boothIds.length === 0) {
      res.json({ monthly: [], total: 0 });
      return;
    }

    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 6);

    const photos = await prisma.app_info.findMany({
      where: {
        idBooth:  { in: boothIds },
        typeInfo: 10,
        when:     { gte: sixMonthsAgo },
      },
      select:  { when: true },
      orderBy: { when: 'asc' },
    });

    const monthly: Record<string, number> = {};
    photos.forEach(p => {
      const key = `${p.when.getFullYear()}-${String(p.when.getMonth() + 1).padStart(2, '0')}`;
      monthly[key] = (monthly[key] || 0) + 1;
    });

    res.json({
      monthly: Object.entries(monthly).map(([month, count]) => ({ month, count })),
      total:   photos.length,
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: 'Error fetching owner stats' });
  }
};