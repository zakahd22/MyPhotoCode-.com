// src/app/pages/dev-alerts/dev-alerts.component.ts
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { environment } from '../../../environments/environment';

@Component({
  selector: 'app-dev-alerts',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './dev-alerts.component.html',
  styleUrls: ['./dev-alerts.component.scss'],
})
export class DevAlertsComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private api = environment.apiUrl;

  // ── Views ──────────────────────────────────────────────────────────────
  view: 'dashboard' | 'stats' | 'booth' = 'dashboard';

  // ── Dashboard (alertas activas) ────────────────────────────────────────
  summary:      any    = null;
  activeAlerts: any[]  = [];
  recentErrors: any[]  = [];
  loading       = false;
  errorMsg      = '';

  // ── Stats ──────────────────────────────────────────────────────────────
  stats:        any    = null;
  statsLoading  = false;

  // ── Booth detail ───────────────────────────────────────────────────────
  selectedBooth: any   = null;
  boothAlerts:  any[]  = [];
  boothErrors:  any[]  = [];
  boothLoading  = false;

  // ── Auto-refresh ───────────────────────────────────────────────────────
  private refreshTimer: any;
  lastRefresh: Date | null = null;
  autoRefresh = true;

  // ── Filters ────────────────────────────────────────────────────────────
  filterType = '';

  constructor(private http: HttpClient, private route: ActivatedRoute) {}

  ngOnInit() {
    this.loadAlerts();
    this.startAutoRefresh();
  }

  ngOnDestroy() {
    clearInterval(this.refreshTimer);
  }

  get headers() {
    return new HttpHeaders({
      Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || '')
    });
  }

  // ── Load active alerts ─────────────────────────────────────────────────
  loadAlerts() {
    this.loading  = true;
    this.errorMsg = '';
    this.http.get<any>(`${this.api}/dev-alerts`, { headers: this.headers }).subscribe({
      next: res => {
        this.summary      = res.summary;
        this.activeAlerts = res.activeAlerts ?? [];
        this.recentErrors = res.recentErrors ?? [];
        this.lastRefresh  = new Date();
        this.loading      = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMsg = 'Error cargando alertas (' + (err.status || 'network') + ')';
        this.loading  = false;
        this.cdr.markForCheck();
      }
    });
  }

  // ── Load stats ─────────────────────────────────────────────────────────
  loadStats() {
    this.view         = 'stats';
    this.statsLoading = true;
    this.http.get<any>(`${this.api}/dev-alerts/stats`, { headers: this.headers }).subscribe({
      next: res => {
        this.stats        = res.stats;
        this.statsLoading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.statsLoading = false; this.cdr.markForCheck(); }
    });
  }

  // ── Open booth detail ──────────────────────────────────────────────────
  openBooth(boothId: number) {
    this.view         = 'booth';
    this.boothLoading = true;
    this.selectedBooth = null;
    this.boothAlerts  = [];
    this.boothErrors  = [];
    this.cdr.markForCheck();

    this.http.get<any>(`${this.api}/dev-alerts/booth/${boothId}`, { headers: this.headers }).subscribe({
      next: res => {
        this.selectedBooth = res.booth;
        this.boothAlerts   = res.alerts ?? [];
        this.boothErrors   = res.errors ?? [];
        this.boothLoading  = false;
        this.cdr.markForCheck();
      },
      error: () => { this.boothLoading = false; this.cdr.markForCheck(); }
    });
  }

  // ── Resolve alert ──────────────────────────────────────────────────────
  resolveAlert(alertId: number) {
    this.http.post<any>(
      `${this.api}/dev-alerts/resolve/${alertId}`, {},
      { headers: this.headers }
    ).subscribe({
      next: () => {
        this.activeAlerts = this.activeAlerts.filter(a => a.id !== alertId);
        if (this.summary) this.summary.totalActive = Math.max(0, this.summary.totalActive - 1);
        this.cdr.markForCheck();
      }
    });
  }

  // ── Auto-refresh cada 60 segundos ─────────────────────────────────────
  startAutoRefresh() {
    this.refreshTimer = setInterval(() => {
      if (this.autoRefresh && this.view === 'dashboard') {
        this.loadAlerts();
      }
    }, 60000);
  }

  toggleAutoRefresh() {
    this.autoRefresh = !this.autoRefresh;
  }

  goBack() {
    this.view = 'dashboard';
    this.cdr.markForCheck();
  }

  // ── Filtered alerts ────────────────────────────────────────────────────
  get filteredAlerts(): any[] {
    if (!this.filterType) return this.activeAlerts;
    return this.activeAlerts.filter(a => String(a.typeAlert) === this.filterType);
  }

  // ── Helpers ────────────────────────────────────────────────────────────
  timeAgo(dt: string): string {
    const mins = Math.floor((Date.now() - new Date(dt).getTime()) / 60000);
    if (mins < 1)    return 'ahora';
    if (mins < 60)   return mins + 'min';
    if (mins < 1440) return Math.floor(mins / 60) + 'h';
    return Math.floor(mins / 1440) + 'd';
  }

  formatDate(d: string | null): string {
    if (!d) return '—';
    return new Date(d).toLocaleString('es-ES', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  isOldConnection(dt: string | null): boolean {
  if (!dt) return true;
  const hours = (Date.now() - new Date(dt).getTime()) / 3600000;
  return hours > 24;
}

  get uniqueAlertTypes(): number[] {
    return [...new Set(this.activeAlerts.map(a => a.typeAlert))];
  }

  get maxErrorCount(): number {
    return Math.max(...(this.stats?.topBooths?.map((b: any) => b.errorCount) ?? [1]));
  }

  barPct(count: number): number {
    return Math.round((count / this.maxErrorCount) * 100);
  }
}