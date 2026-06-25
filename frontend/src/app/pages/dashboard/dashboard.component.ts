// dashboard.component.ts — MENÚ CORREGIDO PARA MANUFACTURER
import { Component, computed, signal, inject } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { CommonModule } from '@angular/common';
import { Router, RouterModule, NavigationEnd } from '@angular/router';
import { filter, map, startWith } from 'rxjs/operators';
import { AuthService, UserRole } from '../../services/auth.service';
import { LangService } from '../../services/lang.service';

type Lang = 'en' | 'es';

interface MenuItem {
  id: string;
  icon: string;
  roles: UserRole[];
}

const MENU_LABELS: Record<Lang, Record<string, string>> = {
  en: {
    home:        'Home',
    owners:      'Owners',
    photobooths: 'PhotoBooths',
    events:      'Events',
    photos:      'Photos',
    dongles:     'Dongles',
    emails:      'Emails',
    components:  'Components',
    incidents:   'Incidents',
    'dev-alerts': 'Dev Alerts',
    manuals:     'Manuals',
    templates:   'Templates',
    audits:      'Audits',
    fcode:       'F-Code',
    upgrades:    'Upgrades',
    productions: 'Production Orders',
  },
  es: {
    home:        'Inicio',
    owners:      'Propietarios',
    photobooths: 'Fotomatones',
    events:      'Eventos',
    photos:      'Fotos',
    dongles:     'Dongles',
    emails:      'Correos',
    components:  'Componentes',
    incidents:   'Incidencias',
    'dev-alerts': 'Alertas Dev',
    manuals:     'Manuales',
    templates:   'Plantillas',
    audits:      'Auditorías',
    fcode:       'F-Code',
    upgrades:    'Actualizaciones',
    productions: 'Órdenes de Producción',

  },
};

const UI_LABELS: Record<Lang, Record<string, string>> = {
  en: {
    panel:           'Panel',
    logout:          'Sign out',
    toggleSidebar:   'Toggle sidebar',
    incident:        'active incident',
    incidents:       'active incidents',
    impersonating:   'Viewing as',
    backToSuper:     '← Back to Super Admin',
  },
  es: {
    panel:           'Panel',
    logout:          'Salir',
    toggleSidebar:   'Colapsar menú',
    incident:        'incidencia activa',
    incidents:       'incidencias activas',
    impersonating:   'Viendo como',
    backToSuper:     '← Volver a Super Admin',
  },
};

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [CommonModule, RouterModule],
  templateUrl: './dashboard.component.html',
  styleUrls: ['./dashboard.component.scss'],
})
export class DashboardComponent {
  private router = inject(Router);
  private auth = inject(AuthService);
  public langService = inject(LangService);

  sidebarOpen = signal(true);

  /** Usuario actual — reactivo, se actualiza al instante con impersonate/restore */
  user = computed(() => this.auth.currentUser());

  /** true cuando Super Admin está viendo como otro usuario */
  isImpersonating = computed(() => this.auth.isImpersonating());

  // ✅ MENÚ CORREGIDO: Manufacturer tiene acceso a todas sus secciones
  allMenuItems: MenuItem[] = [
    // 🏠 Home — Todos los roles
    { id: 'home',        icon: '🏠', roles: ['super','manufacturer','distributor','owner','customer','consultant'] },

    // 👥 Owners — Super (CRM), Distributor (sus owners), Owner (Mi Perfil), Consultant (auditoría)
    // ❌ Manufacturer NO tiene acceso
    { id: 'owners',      icon: '👥', roles: ['super','distributor','owner','consultant'] },

    // 📷 PhotoBooths — Super (todas), Manufacturer (técnico), Distributor (sus ventas), Owner (suyas), Consultant (lectura)
    { id: 'photobooths', icon: '📷', roles: ['super','manufacturer','distributor','owner','consultant'] },

    // 🎉 Events — Super, Distributor (estadísticas región), Owner (suyos), Customer (galería PIN), Consultant (lectura)
    // ❌ Manufacturer NO tiene acceso
    { id: 'events',      icon: '🎉', roles: ['super','distributor','owner','customer','consultant'] },

    // 🖼️ Photos — Super, Owner (moderar), Customer (galería), Consultant (lectura)
    // ❌ Manufacturer NO tiene acceso
    { id: 'photos',      icon: '🖼️', roles: ['super','owner','customer','consultant'] },

    // 🔑 Dongles — Super (generar licencias), Manufacturer (vincular en fábrica)
    { id: 'dongles',     icon: '🔑', roles: ['super','manufacturer'] },

    // ✉️ Emails — Super (SMTP global), Owner (plantillas para invitados)
    // ❌ Manufacturer NO tiene acceso
    { id: 'emails',      icon: '✉️', roles: ['super','owner'] },

    // 🔧 Components — Super (inventario global), Manufacturer (taller, piezas, RMA)
    { id: 'components',  icon: '🔧', roles: ['super','manufacturer'] },

    // 🚨 Incidents — Owner (abrir tickets), Distributor (Nivel 1), Super/Manufacturer (Nivel 2, cerrar), Consultant (lectura)
    { id: 'incidents',   icon: '🚨', roles: ['super','manufacturer','distributor','owner','consultant'] },

    // ⚡ Dev-Alerts — Super (logs), Manufacturer (mantenimiento predictivo)
    { id: 'dev-alerts',  icon: '⚡', roles: ['super'] },

    // 📖 Manuals — Super (subir PDFs), Manufacturer (subir PDFs), Distributor/Owner (descargar)
    { id: 'manuals',     icon: '📖', roles: ['super','manufacturer','distributor','owner'] },

    // 🎨 Templates — Super (catálogo base), Manufacturer (catálogo base), Owner (subir PNGs personalizados)
    { id: 'templates',   icon: '🎨', roles: ['super','manufacturer','owner'] },

    // 🔍 Audits — Super (recaudación global), Distributor (su región), Owner (suyas), Consultant (lectura)
    // ❌ Manufacturer NO tiene acceso
    { id: 'audits',      icon: '🔍', roles: ['super','distributor','owner','consultant'] },

    // 💾 F-Code — Super (generar PIN, Grace Plays)
    // ❌ Manufacturer NO tiene acceso
    { id: 'fcode',       icon: '💾', roles: ['super'] },

    // 🚀 Upgrades — Super (desplegar), Manufacturer (subir .exe, Canary Rollout)
    { id: 'upgrades',    icon: '🚀', roles: ['super','manufacturer'] },

    { id: 'productions', icon: '🏭', roles: ['super', 'manufacturer'] },
    

    { id: 'finishpb', icon: '', roles: ['super', 'manufacturer'] },
  ];

  /** Menú filtrado por rol del usuario actual — se recalcula automáticamente */
  menuItems = computed(() => {
    const role = this.user()?.role;
    if (!role) return [];
    return this.allMenuItems.filter(item => item.roles.includes(role));
  });

  incidents = computed(() => this.user()?.activeIncidents ?? 0);

  lang = computed(() => this.langService.lang());

  activePage = toSignal(
    this.router.events.pipe(
      filter((e): e is NavigationEnd => e instanceof NavigationEnd),
      map(e => this.extractPage(e.urlAfterRedirects)),
      startWith(this.extractPage(this.router.url)),
    ),
    { initialValue: this.extractPage(this.router.url) }
  );

  currentPageTitle = computed(() => MENU_LABELS[this.lang()][this.activePage()] ?? this.activePage());

  roleLabel = computed(() => {
    const labels: Record<UserRole, Record<Lang, string>> = {
      super:        { en: 'Super Admin',  es: 'Super Admin' },
      manufacturer: { en: 'Manufacturer', es: 'Fabricante' },
      distributor:  { en: 'Distributor',  es: 'Distribuidor' },
      owner:        { en: 'Owner',        es: 'Propietario' },
      customer:     { en: 'Customer',     es: 'Cliente' },
      consultant:   { en: 'Consultant',   es: 'Consultor' },
    };
    const role = this.user()?.role;
    return role ? labels[role][this.lang()] : '';
  });

  private extractPage(url: string): string {
    const segments = url.split('/');
    const last = segments[segments.length - 1].split('?')[0];
    return last || 'home';
  }

  isActive(id: string): boolean {
    return this.activePage() === id;
  }

  tMenu(id: string): string { return MENU_LABELS[this.lang()][id] ?? id; }
  t(key: string): string    { return UI_LABELS[this.lang()][key] ?? key; }
  setLang(l: Lang)          { this.langService.setLang(l); }
  toggleSidebar()           { this.sidebarOpen.update(v => !v); }
  logout()                  { this.auth.logout(); }

  /** Volver al usuario original (Super Admin) */
  backToSuper() {
    this.auth.restoreOriginalUser();
  }
}