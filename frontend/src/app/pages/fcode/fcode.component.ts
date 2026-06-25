import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { environment } from '../../../environments/environment';

type Lang = 'en' | 'es';

const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  en: {
    title: 'F-Code Manager',
    subtitle: 'Remote Software Licensing',
    loading: 'Loading...',
    error: 'Error loading F-Codes',
    totalActive: 'Active',
    expiringSoon: 'Expiring ≤5d',
    expired: 'Expired',
    noCode: 'No Code',
    generate: 'Generate Code',
    reset: 'Reset',
    disable: 'Disable',
    history: 'History',
    back: '← Back',
    dongle: 'Dongle',
    booth: 'Booth',
    owner: 'Owner',
    status: 'Status',
    daysLeft: 'Days Left',
    expires: 'Expires',
    code: 'Code',
    puk: 'PUK',
    gracePlays: 'Grace Plays',
    dateEnd: 'Valid Until',
    generated: 'Generated',
    active: 'Active',
    warning: 'Warning',
    expiredStatus: 'Expired',
    noCodeStatus: 'No Code',
    generateTitle: 'Generate New Code',
    daysLabel: 'Days of validity:',
    graceLabel: 'Grace plays:',
    sendEmail: 'Send email to owner',
    generateBtn: 'Generate',
    generating: 'Generating...',
    success: 'Code generated successfully',
    copy: 'Copy',
    copied: 'Copied!',
    resetTitle: 'Emergency Reset',
    resetConfirm: 'This will generate a reset code to block the machine immediately.',
    resetBtn: 'Generate Reset Code',
    disableTitle: 'Disable Last Code',
    disableConfirm: 'This will invalidate the most recent code for this dongle.',
    disableBtn: 'Disable Code',
    filterAll: 'All',
    filterWarning: 'Warning',
    filterExpired: 'Expired',
    searchPlaceholder: 'Search by dongle, booth or owner...',
  },
  es: {
    title: 'Gestor F-Code',
    subtitle: 'Licenciamiento Remoto de Software',
    loading: 'Cargando...',
    error: 'Error cargando F-Codes',
    totalActive: 'Activos',
    expiringSoon: 'Expiran ≤5d',
    expired: 'Expirados',
    noCode: 'Sin Código',
    generate: 'Generar Código',
    reset: 'Resetear',
    disable: 'Deshabilitar',
    history: 'Historial',
    back: '← Volver',
    dongle: 'Dongle',
    booth: 'Cabina',
    owner: 'Propietario',
    status: 'Estado',
    daysLeft: 'Días Rest.',
    expires: 'Expira',
    code: 'Código',
    puk: 'PUK',
    gracePlays: 'Juegos Gracia',
    dateEnd: 'Válido Hasta',
    generated: 'Generado',
    active: 'Activo',
    warning: 'Advertencia',
    expiredStatus: 'Expirado',
    noCodeStatus: 'Sin Código',
    generateTitle: 'Generar Nuevo Código',
    daysLabel: 'Días de validez:',
    graceLabel: 'Juegos de gracia:',
    sendEmail: 'Enviar email al propietario',
    generateBtn: 'Generar',
    generating: 'Generando...',
    success: 'Código generado correctamente',
    copy: 'Copiar',
    copied: '¡Copiado!',
    resetTitle: 'Reset de Emergencia',
    resetConfirm: 'Esto generará un código de reset para bloquear la máquina inmediatamente.',
    resetBtn: 'Generar Código Reset',
    disableTitle: 'Deshabilitar Último Código',
    disableConfirm: 'Esto invalidará el código más reciente de este dongle.',
    disableBtn: 'Deshabilitar Código',
    filterAll: 'Todos',
    filterWarning: 'Advertencia',
    filterExpired: 'Expirados',
    searchPlaceholder: 'Buscar por dongle, cabina o propietario...',
  },
};

@Component({
  selector: 'app-fcode',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './fcode.component.html',
  styleUrls: ['./fcode.component.scss'],
})
export class FcodeComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);

  // ── Data ─────────────────────────────────────────────────────────────────
  items: any[] = [];
  stats: any = null;
  loading = false;
  errorMsg = '';
  search = '';
  statusFilter = '';

  // ── Views ────────────────────────────────────────────────────────────────
  view: 'list' | 'detail' | 'generate' = 'list';
  selectedDongle: any = null;
  dongleHistory: any[] = [];
  historyLoading = false;

  // ── Generate form ────────────────────────────────────────────────────────
  genDays = 30;
  genGrace = 15;
  genSendEmail = false;
  genLoading = false;
  genResult: any = null;

  // ── Other actions ──────────────────────────────────────────────────────
  resetResult: any = null;
  disableLoading = false;
  copiedCode = false;

  // ── Lang ─────────────────────────────────────────────────────────────────
  lang: Lang = 'en';
  t = (key: string) => TRANSLATIONS[this.lang][key] || key;
  private api = environment.apiUrl;

  constructor(private http: HttpClient, private route: ActivatedRoute) {}

  ngOnInit() {
    const resolved = this.route.snapshot.data['initial'];
    if (resolved && !resolved.error && resolved.data) {
      this.items = resolved.data;
      this.cdr.markForCheck();
    } else {
      this.fetch();
    }
    this.fetchStats();
  }

  get headers() {
    return new HttpHeaders({
      Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || '')
    });
  }

  // ── Fetch ────────────────────────────────────────────────────────────────
  fetch() {
    this.loading = true;
    this.errorMsg = '';
    this.http.get<any>(this.api + '/fcode', { headers: this.headers }).subscribe({
      next: res => {
        this.items = res.data || [];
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

  fetchStats() {
    this.http.get<any>(this.api + '/fcode/stats', { headers: this.headers }).subscribe({
      next: res => { this.stats = res.stats; this.cdr.markForCheck(); },
      error: () => {}
    });
  }

  // ── Filtered items ───────────────────────────────────────────────────────
  get filteredItems(): any[] {
    let result = this.items;
    if (this.statusFilter) {
      result = result.filter(i => i.status === this.statusFilter);
    }
    if (this.search.trim()) {
      const q = this.search.toLowerCase();
      result = result.filter(i =>
        String(i.idDongle).includes(q) ||
        (i.boothName && i.boothName.toLowerCase().includes(q)) ||
        (i.ownerName && i.ownerName.toLowerCase().includes(q)) ||
        (i.serialnumber && i.serialnumber.toLowerCase().includes(q))
      );
    }
    return result;
  }

  // ── Detail view ──────────────────────────────────────────────────────────
  openDetail(item: any) {
    this.view = 'detail';
    this.selectedDongle = item;
    this.dongleHistory = [];
    this.historyLoading = true;
    this.resetResult = null;
    this.cdr.markForCheck();

    this.http.get<any>(`${this.api}/fcode/dongle/${item.idDongle}`, { headers: this.headers }).subscribe({
      next: res => {
        this.dongleHistory = res.history || [];
        this.historyLoading = false;
        this.cdr.markForCheck();
      },
      error: () => { this.historyLoading = false; this.cdr.markForCheck(); }
    });
  }

  goBack() {
    this.view = 'list';
    this.selectedDongle = null;
    this.genResult = null;
    this.resetResult = null;
    this.cdr.markForCheck();
  }

  // ── Generate code ──────────────────────────────────────────────────────
  openGenerate(item: any) {
    this.selectedDongle = item;
    this.genDays = 30;
    this.genGrace = 15;
    this.genSendEmail = false;
    this.genResult = null;
    this.view = 'generate';
    this.cdr.markForCheck();
  }

  generateCode() {
    if (!this.selectedDongle) return;
    this.genLoading = true;
    this.genResult = null;
    this.cdr.markForCheck();

    this.http.post<any>(`${this.api}/fcode/generate`, {
      idDongle: this.selectedDongle.idDongle,
      days: this.genDays,
      gracePlays: this.genGrace,
      sendEmail: this.genSendEmail,
    }, { headers: this.headers }).subscribe({
      next: res => {
        this.genResult = res.data;
        this.genLoading = false;
        this.fetch(); // refresca lista
        this.fetchStats();
        this.cdr.markForCheck();
      },
      error: () => { this.genLoading = false; this.cdr.markForCheck(); }
    });
  }

  // ── Reset dongle ─────────────────────────────────────────────────────────
  resetDongle() {
    if (!this.selectedDongle) return;
    this.http.post<any>(`${this.api}/fcode/reset`, {
      idDongle: this.selectedDongle.idDongle,
    }, { headers: this.headers }).subscribe({
      next: res => {
        this.resetResult = res.data;
        this.cdr.markForCheck();
      }
    });
  }

  // ── Disable code ───────────────────────────────────────────────────────────
  disableLastCode() {
    if (!this.selectedDongle?.lastReg?.id) return;
    this.disableLoading = true;
    this.http.post<any>(`${this.api}/fcode/disable`, {
      regId: this.selectedDongle.lastReg.id,
    }, { headers: this.headers }).subscribe({
      next: () => {
        this.disableLoading = false;
        this.selectedDongle.lastReg.disabled = 1;
        this.fetch();
        this.cdr.markForCheck();
      },
      error: () => { this.disableLoading = false; this.cdr.markForCheck(); }
    });
  }

  // ── Copy to clipboard ──────────────────────────────────────────────────
  copyCode(code: string) {
    navigator.clipboard.writeText(code).then(() => {
      this.copiedCode = true;
      setTimeout(() => { this.copiedCode = false; this.cdr.markForCheck(); }, 2000);
      this.cdr.markForCheck();
    });
  }

  // ── Helpers ──────────────────────────────────────────────────────────────
  statusClass(status: string): string {
    return {
      active: 'status-active',
      warning: 'status-warning',
      expired: 'status-expired',
      'no-code': 'status-no-code',
    }[status] || '';
  }

  statusLabel(status: string): string {
    return {
      active: this.t('active'),
      warning: this.t('warning'),
      expired: this.t('expiredStatus'),
      'no-code': this.t('noCodeStatus'),
    }[status] || status;
  }

  formatDate(d: string | null): string {
    if (!d) return '—';
    return new Date(d).toLocaleDateString(this.lang === 'es' ? 'es-ES' : 'en-US', {
      day: '2-digit', month: 'short', year: 'numeric'
    });
  }

  formatDateTime(d: string | null): string {
    if (!d) return '—';
    return new Date(d).toLocaleString(this.lang === 'es' ? 'es-ES' : 'en-US', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }
}
