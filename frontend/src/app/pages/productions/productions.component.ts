// src/app/pages/productions/productions.component.ts
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { environment } from '../../../environments/environment';

interface BoothType {
  id: number;
  char: string;
  name: string;
  modelSN: number;
  lastSN: number;
}

interface Production {
  id: number;
  boothType: string;
  numProducts: number;
  startDate: string;
  endDate: string;
  status: number;
  generated: number;
  finished: number;
  inProduction: number;
}

interface ProductionDetail {
  id: number;
  boothType: string;
  numProducts: number;
  startDate: string;
  endDate: string;
  status: number;
  booths: {
    sn: string;
    idBooth: number;
    cldStatus: number;
    startProduction: string | null;
    endProduction: string | null;
    controlQuality: string | null;
  }[];
}

const STATUS_LABELS: Record<number, string> = {
  0: 'Abierta',
  1: 'Cerrada',
  2: 'Cancelada',
};

const STATUS_CLASS: Record<number, string> = {
  0: 'badge-open',
  1: 'badge-closed',
  2: 'badge-cancelled',
};

const BOOTH_STATUS_LABELS: Record<number, string> = {
  '-1': 'Sin asignar',
   0: 'En producción',
   1: 'Terminada',
   2: 'Stock',
   3: 'Vendida',
} as any;

@Component({
  selector: 'app-productions',
  standalone: true,
  imports: [CommonModule, FormsModule],
  styleUrls: ['./productions.component.scss'],  
  templateUrl: './productions.component.html',
})
export class ProductionsComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  private api = environment.apiUrl;

  // ── List ──────────────────────────────────────────────────────────────
  productions: Production[] = [];
  loading = false;
  error = '';
  total = 0;
  page = 1;
  pages = 1;
  filterStatus = '';

  // ── Detail modal ──────────────────────────────────────────────────────
  detail: ProductionDetail | null = null;
  loadingDetail = false;

  // ── Create form ───────────────────────────────────────────────────────
  showForm = false;
  boothTypes: BoothType[] = [];
  loadingTypes = false;
  form = { boothTypeId: '', boothType: '', numProducts: 1 };
  creating = false;
  createError = '';
  createSuccess = '';

  constructor(private http: HttpClient) {}

  get headers() {
    return new HttpHeaders({
      Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || ''),
    });
  }

  ngOnInit() {
    this.load();
  }

  // ── Load list ─────────────────────────────────────────────────────────
  load(page = 1) {
    this.loading = true;
    this.error = '';
    this.page = page;

    const statusParam = this.filterStatus !== '' ? `&status=${this.filterStatus}` : '';

    this.http
      .get<any>(`${this.api}/productions?page=${page}&limit=20${statusParam}`, {
        headers: this.headers,
      })
      .subscribe({
        next: (res) => {
          this.productions = res.data;
          this.total = res.total;
          this.pages = res.pages;
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: (err) => {
          this.error = err.error?.error?.message || 'Error al cargar las órdenes';
          this.loading = false;
          this.cdr.markForCheck();
        },
      });
  }

  // ── Open detail ───────────────────────────────────────────────────────
  openDetail(id: number) {
    this.detail = null;
    this.loadingDetail = true;
    this.cdr.markForCheck();

    this.http
      .get<any>(`${this.api}/productions/${id}`, { headers: this.headers })
      .subscribe({
        next: (res) => {
          this.detail = res.data;
          this.loadingDetail = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.loadingDetail = false;
          this.cdr.markForCheck();
        },
      });
  }

  closeDetail() {
    this.detail = null;
    this.cdr.markForCheck();
  }

  // ── Create form ───────────────────────────────────────────────────────
  openForm() {
    this.showForm = true;
    this.createError = '';
    this.createSuccess = '';
    this.form = { boothTypeId: '', boothType: '', numProducts: 1 };
    this.loadTypes();
    this.cdr.markForCheck();
  }

  closeForm() {
    this.showForm = false;
    this.cdr.markForCheck();
  }

  loadTypes() {
    this.loadingTypes = true;
    this.http
      .get<any>(`${this.api}/productions/booth-types`, { headers: this.headers })
      .subscribe({
        next: (res) => {
          this.boothTypes = res.data;
          this.loadingTypes = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.loadingTypes = false;
          this.cdr.markForCheck();
        },
      });
  }

  onTypeChange() {
    const selected = this.boothTypes.find(t => String(t.id) === String(this.form.boothTypeId));
    this.form.boothType = selected?.name || '';
  }

  createProduction() {
    if (!this.form.boothTypeId || !this.form.numProducts) return;

    this.creating = true;
    this.createError = '';
    this.createSuccess = '';
    this.cdr.markForCheck();

    this.http
      .post<any>(
        `${this.api}/productions`,
        {
          boothTypeId: this.form.boothTypeId,
          boothType: this.form.boothType,
          numProducts: this.form.numProducts,
        },
        { headers: this.headers }
      )
      .subscribe({
        next: (res) => {
          this.createSuccess = `Orden creada: ${res.data.serialNumbers.length} máquina(s) — SNs: ${res.data.serialNumbers.join(', ')}`;
          this.creating = false;
          this.cdr.markForCheck();
          this.load(1);
        },
        error: (err) => {
          this.createError = err.error?.error?.message || 'Error al crear la orden';
          this.creating = false;
          this.cdr.markForCheck();
        },
      });
  }

  // ── Close/cancel order ────────────────────────────────────────────────
  closeOrder(id: number) {
    if (!confirm('¿Cerrar esta orden? Solo si todas las máquinas están en Status 1.')) return;

    this.http
      .patch<any>(`${this.api}/productions/${id}`, { status: 1 }, { headers: this.headers })
      .subscribe({
        next: () => this.load(this.page),
        error: (err) => alert(err.error?.error?.message || 'Error al cerrar la orden'),
      });
  }

  // ── Helpers ───────────────────────────────────────────────────────────
  statusLabel(s: number)      { return STATUS_LABELS[s]      ?? 'Desconocido'; }
  statusClass(s: number)      { return STATUS_CLASS[s]       ?? ''; }
  boothStatusLabel(s: number) { return BOOTH_STATUS_LABELS[s] ?? s; }

  progress(p: Production): number {
    if (!p.numProducts) return 0;
    return Math.round((p.finished / p.numProducts) * 100);
  }
}