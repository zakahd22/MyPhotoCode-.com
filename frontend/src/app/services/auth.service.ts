import { Injectable, signal } from "@angular/core";
import { Router } from "@angular/router";

export type UserRole = "super" | "manufacturer" | "distributor" | "owner" | "customer" | "consultant";

export interface AuthUser {
  id: number;
  username: string;
  role: UserRole;
  rental?: { id: number; name: string } | null;
  activeIncidents?: number;
}

@Injectable({ providedIn: "root" })
export class AuthService {
  private readonly TOKEN_KEY        = "mpc_token";
  private readonly REFRESH_KEY      = "mpc_refresh";
  private readonly USER_KEY         = "mpc_user";
  private readonly ORIGINAL_TOKEN   = "mpc_original_token";
  private readonly ORIGINAL_REFRESH = "mpc_original_refresh";
  private readonly ORIGINAL_USER    = "mpc_original_user";
  private readonly API              = "http://localhost:3000/api/v2";

  /** Signal reactivo — cualquier cambio actualiza toda la UI automáticamente */
  currentUser = signal<AuthUser | null>(this.loadUser());

  /** true cuando Super Admin está viendo como otro usuario */
  isImpersonating = signal<boolean>(!!localStorage.getItem(this.ORIGINAL_USER));

  constructor(private router: Router) {}

  // ═══════════════════════════════════════════════════════════
  // LOGIN NORMAL
  // ═══════════════════════════════════════════════════════════

  async login(username: string, password: string): Promise<void> {
    const res = await fetch(this.API + "/auth/owner/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ username, password }),
    });

    const json = await res.json();

    if (!res.ok || !json.success) {
      throw new Error(json.error?.message || "Usuario o contraseña incorrectos");
    }

    const { accessToken, refreshToken, session } = json.data;

    localStorage.setItem(this.TOKEN_KEY,   accessToken);
    localStorage.setItem(this.REFRESH_KEY, refreshToken);
    localStorage.setItem(this.USER_KEY,    JSON.stringify(session));

    this.currentUser.set(session);
    this.isImpersonating.set(false);
  }

  // ═══════════════════════════════════════════════════════════
  // IMPERSONATE — Super Admin login como otro usuario
  // ═══════════════════════════════════════════════════════════

  async impersonate(ownerId: number): Promise<void> {
    // 1. Guardar sesión actual (Super Admin) antes de cambiar
    const currentToken   = localStorage.getItem(this.TOKEN_KEY);
    const currentRefresh = localStorage.getItem(this.REFRESH_KEY);
    const currentUser    = this.currentUser();

    if (currentToken)   localStorage.setItem(this.ORIGINAL_TOKEN,   currentToken);
    if (currentRefresh) localStorage.setItem(this.ORIGINAL_REFRESH, currentRefresh);
    if (currentUser)    localStorage.setItem(this.ORIGINAL_USER,    JSON.stringify(currentUser));

    // 2. Llamar al backend para obtener token del owner
    const res = await fetch(this.API + "/auth/impersonate", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Authorization": "Bearer " + currentToken,
      },
      body: JSON.stringify({ ownerId }),
    });

    const json = await res.json();

    if (!res.ok || !json.success) {
      throw new Error(json.error?.message || "Error al cambiar de usuario");
    }

    const { accessToken, refreshToken, session } = json.data;

    // 3. Guardar nueva sesión (Owner)
    localStorage.setItem(this.TOKEN_KEY,   accessToken);
    localStorage.setItem(this.REFRESH_KEY, refreshToken);
    localStorage.setItem(this.USER_KEY,    JSON.stringify(session));

    // 4. ✅ ACTUALIZAR SIGNALS — esto dispara change detection en toda la UI
    this.currentUser.set(session);
    this.isImpersonating.set(true);
  }

  // ═══════════════════════════════════════════════════════════
  // RESTORE — Volver al usuario original (Super Admin)
  // ═══════════════════════════════════════════════════════════

  restoreOriginalUser(): void {
    const originalToken   = localStorage.getItem(this.ORIGINAL_TOKEN);
    const originalRefresh = localStorage.getItem(this.ORIGINAL_REFRESH);
    const originalUserRaw = localStorage.getItem(this.ORIGINAL_USER);

    if (!originalToken || !originalUserRaw) {
      this.logout();
      return;
    }

    const originalUser: AuthUser = JSON.parse(originalUserRaw);

    // Restaurar sesión original
    localStorage.setItem(this.TOKEN_KEY,   originalToken);
    if (originalRefresh) localStorage.setItem(this.REFRESH_KEY, originalRefresh);
    localStorage.setItem(this.USER_KEY,    JSON.stringify(originalUser));

    // Limpiar datos de impersonación
    localStorage.removeItem(this.ORIGINAL_TOKEN);
    localStorage.removeItem(this.ORIGINAL_REFRESH);
    localStorage.removeItem(this.ORIGINAL_USER);

    // ✅ ACTUALIZAR SIGNALS
    this.currentUser.set(originalUser);
    this.isImpersonating.set(false);

    // Navegar a owners (donde estaba el Super Admin)
    this.router.navigate(["/dashboard/owners"]);
  }

  // ═══════════════════════════════════════════════════════════
  // LOGOUT
  // ═══════════════════════════════════════════════════════════

  logout(): void {
    // Si está impersonando, limpiar también datos originales
    localStorage.removeItem(this.ORIGINAL_TOKEN);
    localStorage.removeItem(this.ORIGINAL_REFRESH);
    localStorage.removeItem(this.ORIGINAL_USER);

    localStorage.removeItem(this.TOKEN_KEY);
    localStorage.removeItem(this.REFRESH_KEY);
    localStorage.removeItem(this.USER_KEY);

    this.currentUser.set(null);
    this.isImpersonating.set(false);
    this.router.navigate(["/login"]);
  }

  // ═══════════════════════════════════════════════════════════
  // HELPERS
  // ═══════════════════════════════════════════════════════════

  isLoggedIn(): boolean {
    return !!localStorage.getItem(this.TOKEN_KEY);
  }

  getToken(): string | null {
    return localStorage.getItem(this.TOKEN_KEY);
  }

  hasRole(...roles: UserRole[]): boolean {
    const user = this.currentUser();
    return !!user && roles.includes(user.role);
  }

  hasLevel(maxLevel: number): boolean {
    const levels: Record<UserRole, number> = {
      super: 1, manufacturer: 2, distributor: 3,
      owner: 4, customer: 5, consultant: 6,
    };
    const user = this.currentUser();
    return !!user && levels[user.role] <= maxLevel;
  }

  private loadUser(): AuthUser | null {
    try {
      const raw = localStorage.getItem(this.USER_KEY);
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }
}