import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { environment } from '../../../environments/environment';

type Lang = 'en' | 'es';

const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  en: {
    title: 'Upgrades',
    subtitle: 'OTA Software Updates',
    loading: 'Loading...',
    error: 'Error loading upgrades',
    versions: 'Versions',
    rules: 'Rules',
    booths: 'Booths',
    newVersion: 'New Version',
    newRule: 'New Rule',
    versionName: 'Version Name',
    uploadFile: 'Upload File',
    dragDrop: 'Drag & drop or click to upload',
    fromVersion: 'From Version (UPGRADEid)',
    toVersion: 'To Version (idBootDC)',
    allowedIds: 'Allowed Booth IDs (Canary)',
    allowedIdsHelp: 'Leave empty for all, or comma-separated IDs: 123,456,789',
    response: 'Response Message',
    responseHelp: 'Message sent to booth, e.g.: ok#upgB401ng9550#7',
    create: 'Create',
    creating: 'Creating...',
    delete: 'Delete',
    edit: 'Edit',
    save: 'Save',
    cancel: 'Cancel',
    id: 'ID',
    booth: 'Booth',
    currentVersion: 'Current',
    lastCheck: 'Last Check',
    status: 'Status',
    ok: 'OK',
    pending: 'Pending',
    noData: 'No data',
    back: '← Back',
    confirmDelete: 'Delete this rule?',
    fileSizeError: 'File too large (max 500MB)',
    fileTypeError: 'Only .exe, .zip, .msi allowed',
    uploadSuccess: 'Upload successful',
  },
  es: {
    title: 'Actualizaciones',
    subtitle: 'Actualizaciones OTA Remotas',
    loading: 'Cargando...',
    error: 'Error cargando actualizaciones',
    versions: 'Versiones',
    rules: 'Reglas',
    booths: 'Cabinas',
    newVersion: 'Nueva Versión',
    newRule: 'Nueva Regla',
    versionName: 'Nombre de Versión',
    uploadFile: 'Subir Archivo',
    dragDrop: 'Arrastra o haz click para subir',
    fromVersion: 'Desde Versión (UPGRADEid)',
    toVersion: 'A Versión (idBootDC)',
    allowedIds: 'IDs Cabinas Permitidas (Canary)',
    allowedIdsHelp: 'Vacío = todas, o IDs separados por coma: 123,456,789',
    response: 'Mensaje de Respuesta',
    responseHelp: 'Mensaje enviado a la cabina, ej: ok#upgB401ng9550#7',
    create: 'Crear',
    creating: 'Creando...',
    delete: 'Eliminar',
    edit: 'Editar',
    save: 'Guardar',
    cancel: 'Cancelar',
    id: 'ID',
    booth: 'Cabina',
    currentVersion: 'Actual',
    lastCheck: 'Último Check',
    status: 'Estado',
    ok: 'OK',
    pending: 'Pendiente',
    noData: 'Sin datos',
    back: '← Volver',
    confirmDelete: '¿Eliminar esta regla?',
    fileSizeError: 'Archivo demasiado grande (máx 500MB)',
    fileTypeError: 'Solo .exe, .zip, .msi permitidos',
    uploadSuccess: 'Subida exitosa',
  },
};

@Component({
  selector: 'app-upgrades',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './upgrades.component.html',
  styleUrls: ['./upgrades.component.scss'],
})
export class UpgradesComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);

  // ── Data ─────────────────────────────────────────────────────────────────
  data: any = { versions: [], rules: [], booths: [] };
  stats: any = null;
  loading = false;
  errorMsg = '';

  // ── Views ────────────────────────────────────────────────────────────────
  view: 'list' | 'versions' | 'rules' | 'newVersion' | 'newRule' = 'list';
  activeTab: 'versions' | 'rules' | 'booths' = 'versions';

  // ── New Version form ─────────────────────────────────────────────────────
  newVersionName = '';
  selectedFile: File | null = null;
  uploadProgress = 0;
  uploadLoading = false;
  uploadError = '';

  // ── New Rule form ────────────────────────────────────────────────────────
  ruleFromVersion = '';
  ruleToVersion: number | null = null;
  ruleAllowedIds = '';
  ruleResponse = '';
  ruleLoading = false;

  // ── Edit Rule ────────────────────────────────────────────────────────────
  editingRule: any = null;
  editAllowedIds = '';
  editResponse = '';
  editLoading = false;

  // ── Lang ─────────────────────────────────────────────────────────────────
  lang: Lang = 'en';
  t = (key: string) => TRANSLATIONS[this.lang][key] || key;
  private api = environment.apiUrl;

  constructor(private http: HttpClient, private route: ActivatedRoute) {}

  ngOnInit() {
    const resolved = this.route.snapshot.data['initial'];
    if (resolved && !resolved.error && resolved.data) {
      this.data = resolved.data;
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
    this.http.get<any>(this.api + '/upgrades', { headers: this.headers }).subscribe({
      next: res => {
        this.data = res.data || { versions: [], rules: [], booths: [] };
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
    this.http.get<any>(this.api + '/upgrades/stats', { headers: this.headers }).subscribe({
      next: res => { this.stats = res.stats; this.cdr.markForCheck(); },
      error: () => {}
    });
  }

  // ── Tab switching ────────────────────────────────────────────────────────
  setTab(tab: 'versions' | 'rules' | 'booths') {
    this.activeTab = tab;
    this.cdr.markForCheck();
  }

  // ── File handling ──────────────────────────────────────────────────────
  onFileSelected(event: any) {
    const file = event.target.files?.[0];
    if (file) this.validateAndSetFile(file);
  }

  onFileDrop(event: DragEvent) {
    event.preventDefault();
    const file = event.dataTransfer?.files?.[0];
    if (file) this.validateAndSetFile(file);
  }

  onDragOver(event: DragEvent) {
    event.preventDefault();
  }

  validateAndSetFile(file: File) {
    this.uploadError = '';
    const maxSize = 500 * 1024 * 1024; // 500MB
    const allowedExts = ['.exe', '.zip', '.msi', '.dll'];
    const ext = file.name.slice(file.name.lastIndexOf('.')).toLowerCase();

    if (file.size > maxSize) {
      this.uploadError = this.t('fileSizeError');
      this.cdr.markForCheck();
      return;
    }
    if (!allowedExts.includes(ext)) {
      this.uploadError = this.t('fileTypeError');
      this.cdr.markForCheck();
      return;
    }

    this.selectedFile = file;
    this.cdr.markForCheck();
  }

  removeFile() {
    this.selectedFile = null;
    this.uploadError = '';
    this.cdr.markForCheck();
  }

  // ── Create Version ─────────────────────────────────────────────────────
  createVersion() {
    if (!this.newVersionName.trim()) return;
    this.uploadLoading = true;
    this.uploadError = '';
    this.cdr.markForCheck();

    const formData = new FormData();
    formData.append('textLine', this.newVersionName.trim());
    if (this.selectedFile) {
      formData.append('file', this.selectedFile);
    }

    this.http.post<any>(this.api + '/upgrades/versions', formData, {
      headers: new HttpHeaders({ Authorization: 'Bearer ' + (localStorage.getItem('mpc_token') || '') }),
    }).subscribe({
      next: res => {
        this.uploadLoading = false;
        this.newVersionName = '';
        this.selectedFile = null;
        this.view = 'list';
        this.fetch();
        this.fetchStats();
        this.cdr.markForCheck();
      },
      error: err => {
        this.uploadLoading = false;
        this.uploadError = err.error?.error || 'Upload failed';
        this.cdr.markForCheck();
      }
    });
  }

  // ── Create Rule ────────────────────────────────────────────────────────
  createRule() {
    if (!this.ruleFromVersion.trim() || !this.ruleToVersion || !this.ruleResponse.trim()) return;
    this.ruleLoading = true;
    this.cdr.markForCheck();

    this.http.post<any>(this.api + '/upgrades/rules', {
      UPGRADEid: this.ruleFromVersion.trim(),
      idBootDC: this.ruleToVersion,
      allowedIds: this.ruleAllowedIds.trim() || null,
      response: this.ruleResponse.trim(),
    }, { headers: this.headers }).subscribe({
      next: () => {
        this.ruleLoading = false;
        this.ruleFromVersion = '';
        this.ruleToVersion = null;
        this.ruleAllowedIds = '';
        this.ruleResponse = '';
        this.view = 'list';
        this.fetch();
        this.cdr.markForCheck();
      },
      error: () => { this.ruleLoading = false; this.cdr.markForCheck(); }
    });
  }

  // ── Delete Rule ──────────────────────────────────────────────────────────
  deleteRule(ruleId: number) {
    if (!confirm(this.t('confirmDelete'))) return;
    this.http.delete<any>(`${this.api}/upgrades/rules/${ruleId}`, { headers: this.headers }).subscribe({
      next: () => { this.fetch(); this.cdr.markForCheck(); },
      error: () => {}
    });
  }

  // ── Edit Rule ────────────────────────────────────────────────────────────
  startEditRule(rule: any) {
    this.editingRule = rule;
    this.editAllowedIds = rule.allowedIds || '';
    this.editResponse = rule.response || '';
    this.cdr.markForCheck();
  }

  cancelEditRule() {
    this.editingRule = null;
    this.cdr.markForCheck();
  }

  saveEditRule() {
    if (!this.editingRule) return;
    this.editLoading = true;
    this.http.put<any>(`${this.api}/upgrades/rules/${this.editingRule.id}`, {
      allowedIds: this.editAllowedIds.trim() || null,
      response: this.editResponse.trim(),
    }, { headers: this.headers }).subscribe({
      next: () => {
        this.editLoading = false;
        this.editingRule = null;
        this.fetch();
        this.cdr.markForCheck();
      },
      error: () => { this.editLoading = false; this.cdr.markForCheck(); }
    });
  }

  // ── Helpers ──────────────────────────────────────────────────────────────
  formatDate(d: string | null): string {
    if (!d) return '—';
    return new Date(d).toLocaleString(this.lang === 'es' ? 'es-ES' : 'en-US', {
      day: '2-digit', month: 'short', year: 'numeric',
      hour: '2-digit', minute: '2-digit'
    });
  }

  timeAgo(dt: string): string {
    const mins = Math.floor((Date.now() - new Date(dt).getTime()) / 60000);
    if (mins < 1) return 'ahora';
    if (mins < 60) return mins + 'min';
    if (mins < 1440) return Math.floor(mins / 60) + 'h';
    return Math.floor(mins / 1440) + 'd';
  }

  isCanary(rule: any): boolean {
    return !!rule.allowedIds && rule.allowedIds.trim() !== '';
  }
}