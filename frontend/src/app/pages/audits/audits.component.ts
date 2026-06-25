import { Component, OnInit, OnDestroy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';
import { environment } from '../../../environments/environment';

type Lang = 'en' | 'es';

const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  en: {
    title: 'Audits',
    subtitle: 'Revenue & Sales Analytics',
    loading: 'Loading...',
    error: 'Error loading audits',
    totalRevenue: 'Total Revenue',
    totalSales: 'Total Sales',
    totalSessions: 'Sessions',
    avgPerSession: 'Avg / Session',
    revenueTrend: 'Revenue Trend',
    productBreakdown: 'Product Breakdown',
    topBooths: 'Top Booths',
    recentSales: 'Recent Sales',
    filterToday: 'Today',
    filter7days: 'Last 7 Days',
    filter30days: 'Last 30 Days',
    filterThisMonth: 'This Month',
    filterLastMonth: 'Last Month',
    filterThisYear: 'This Year',
    allBooths: 'All Booths',
    booth: 'Booth',
    location: 'Location',
    owner: 'Owner',
    date: 'Date',
    amount: 'Amount',
    currency: 'Currency',
    product: 'Product',
    material: 'Material',
    qty: 'Qty',
    revenue: 'Revenue',
    transactions: 'Transactions',
    noData: 'No data for this period',
    back: '← Back',
    detailTitle: 'Booth Detail',
    avgTicket: 'Avg Ticket',
    firstSale: 'First Sale',
    lastSale: 'Last Sale',
    sessions: 'Sessions',
    avgDuration: 'Avg Duration',
    minutes: 'min',
  },
  es: {
    title: 'Auditorías',
    subtitle: 'Análisis de Ingresos y Ventas',
    loading: 'Cargando...',
    error: 'Error cargando auditorías',
    totalRevenue: 'Ingresos Totales',
    totalSales: 'Ventas Totales',
    totalSessions: 'Sesiones',
    avgPerSession: 'Media / Sesión',
    revenueTrend: 'Tendencia de Ingresos',
    productBreakdown: 'Desglose por Producto',
    topBooths: 'Top Cabinas',
    recentSales: 'Ventas Recientes',
    filterToday: 'Hoy',
    filter7days: 'Últimos 7 Días',
    filter30days: 'Últimos 30 Días',
    filterThisMonth: 'Este Mes',
    filterLastMonth: 'Mes Pasado',
    filterThisYear: 'Este Año',
    allBooths: 'Todas las Cabinas',
    booth: 'Cabina',
    location: 'Ubicación',
    owner: 'Propietario',
    date: 'Fecha',
    amount: 'Importe',
    currency: 'Moneda',
    product: 'Producto',
    material: 'Material',
    qty: 'Cant.',
    revenue: 'Ingresos',
    transactions: 'Transacciones',
    noData: 'Sin datos para este período',
    back: '← Volver',
    detailTitle: 'Detalle de Cabina',
    avgTicket: 'Ticket Medio',
    firstSale: 'Primera Venta',
    lastSale: 'Última Venta',
    sessions: 'Sesiones',
    avgDuration: 'Duración Media',
    minutes: 'min',
  },
};

@Component({
  selector: 'app-audits',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './audits.component.html',
  styleUrls: ['./audits.component.scss'],
})
export class AuditsComponent implements OnInit, OnDestroy {
  private cdr = inject(ChangeDetectorRef);

  // ── Data ─────────────────────────────────────────────────────────────────
  data: any = null;
  loading = false;
  errorMsg = '';

  // ── Filters ──────────────────────────────────────────────────────────────
  filter = '30days';
  boothFilter = '';
  userBooths: any[] = [];

  // ── Views ────────────────────────────────────────────────────────────────
  view: 'dashboard' | 'booth' = 'dashboard';
  selectedBooth: any = null;
  boothDetail: any = null;
  boothLoading = false;

  // ── Subscriptions ────────────────────────────────────────────────────────
  private sub = new Subscription();
  lang: Lang = 'en';
  t = (key: string) => TRANSLATIONS[this.lang][key] || key;
  private api = environment.apiUrl;

  constructor(private http: HttpClient, private route: ActivatedRoute) {}

  ngOnInit() {
    const resolved = this.route.snapshot.data['initial'];
    if (resolved && !resolved.error && resolved.data) {
      this.data = resolved.data;
      this.userBooths = resolved.data.userBooths ?? [];
      this.cdr.markForCheck();
    } else {
      this.fetch();
    }
  }

  ngOnDestroy() { this.sub.unsubscribe(); }

  get headers() {
    return new HttpHeaders({
      Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || '')
    });
  }

  // ── Fetch dashboard data ────────────────────────────────────────────────
  fetch() {
    this.loading = true;
    this.errorMsg = '';
    const params = `?filter=${this.filter}` + (this.boothFilter ? `&boothId=${this.boothFilter}` : '');

    this.http.get<any>(this.api + '/audits' + params, { headers: this.headers }).subscribe({
      next: res => {
        this.data = res.data ?? null;
        this.userBooths = res.data?.userBooths ?? [];
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMsg = this.t('error') + ' (' + (err.status || 'network') + ')';
        this.loading = false;
        this.cdr.markForCheck();
      }
    });
  }

  onFilterChange() { this.fetch(); }
  onBoothChange() { this.fetch(); }

  // ── Open booth detail ────────────────────────────────────────────────────
  openBooth(boothId: number) {
    this.view = 'booth';
    this.boothLoading = true;
    this.selectedBooth = null;
    this.boothDetail = null;
    this.cdr.markForCheck();

    this.http.get<any>(`${this.api}/audits/booth/${boothId}?filter=${this.filter}`, { headers: this.headers }).subscribe({
      next: res => {
        this.selectedBooth = res.booth;
        this.boothDetail = res;
        this.boothLoading = false;
        this.cdr.markForCheck();
      },
      error: () => {
        this.boothLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  goBack() {
    this.view = 'dashboard';
    this.selectedBooth = null;
    this.boothDetail = null;
    this.cdr.markForCheck();
  }

  // ── Helpers ──────────────────────────────────────────────────────────────
  formatMoney(amount: number, currency = 'EUR'): string {
    return new Intl.NumberFormat(this.lang === 'es' ? 'es-ES' : 'en-US', {
      style: 'currency',
      currency: currency || 'EUR',
    }).format(amount);
  }

  formatDate(d: string | null): string {
    if (!d) return '—';
    return new Date(d).toLocaleString(this.lang === 'es' ? 'es-ES' : 'en-US', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  formatShortDate(d: string | null): string {
    if (!d) return '—';
    return new Date(d).toLocaleDateString(this.lang === 'es' ? 'es-ES' : 'en-US', {
      day: '2-digit', month: 'short'
    });
  }

  timeAgo(dt: string): string {
    const mins = Math.floor((Date.now() - new Date(dt).getTime()) / 60000);
    if (mins < 1)    return 'ahora';
    if (mins < 60)   return mins + 'min';
    if (mins < 1440) return Math.floor(mins / 60) + 'h';
    return Math.floor(mins / 1440) + 'd';
  }

  maxRevenue(): number {
    const vals = this.data?.dailyRevenue?.map((d: any) => d.revenue) ?? [1];
    return Math.max(...vals, 1);
  }

  barPct(revenue: number): number {
    return Math.round((revenue / this.maxRevenue()) * 100);
  }

  maxProductRevenue(): number {
    const vals = this.data?.productBreakdown?.map((p: any) => p.totalRevenue) ?? [1];
    return Math.max(...vals, 1);
  }

  productBarPct(revenue: number): number {
    return Math.round((revenue / this.maxProductRevenue()) * 100);
  }

  maxBoothRevenue(): number {
    const vals = this.data?.topBooths?.map((b: any) => b.revenue) ?? [1];
    return Math.max(...vals, 1);
  }

  boothBarPct(revenue: number): number {
    return Math.round((revenue / this.maxBoothRevenue()) * 100);
  }
}