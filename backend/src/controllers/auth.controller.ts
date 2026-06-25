//auth.controller.ts
import { Request, Response, NextFunction } from 'express';
import * as authService from '../services/auth.service';

export async function ownerLogin(req: Request, res: Response, next: NextFunction) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      res.status(400).json({ success: false, error: { message: 'username y password son obligatorios' } });
      return;
    }
    const ip = req.ip ?? req.socket.remoteAddress ?? 'unknown';
    const result = await authService.loginOwner(username, password, ip);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

export async function userLogin(req: Request, res: Response, next: NextFunction) {
  try {
    const { username, password } = req.body;
    if (!username || !password) {
      res.status(400).json({ success: false, error: { message: 'username y password son obligatorios' } });
      return;
    }
    const result = await authService.loginUser(username, password);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

export async function refresh(req: Request, res: Response, next: NextFunction) {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      res.status(400).json({ success: false, error: { message: 'refreshToken es obligatorio' } });
      return;
    }
    const result = await authService.refreshTokens(refreshToken);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}

export async function logout(_req: Request, res: Response) {
  res.json({ success: true, data: { message: 'Sesion cerrada correctamente' } });
}

export async function me(req: Request, res: Response) {
  res.json({ success: true, data: { user: req.user } });
}

export async function changePassword(req: Request, res: Response, next: NextFunction) {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!currentPassword || !newPassword) {
      res.status(400).json({ success: false, error: { message: 'currentPassword y newPassword son obligatorios' } });
      return;
    }
    const result = await authService.changeUserPassword(req.user!.username, currentPassword, newPassword);
    res.json({ success: true, data: result });
  } catch (err) { next(err); }
}
