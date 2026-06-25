// src/app/pages/emails/emails.component.ts
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';

const TRANSLATIONS: Record<string, Record<string, string>> = {
  en: {
    title:          'Emails',
    tabTemplates:   'Templates',
    tabLogs:        'Send log',
    tabQuestions:   'Questions',
    search:         'Search by email...',
    searchEmail:    'Filter by email...',
    dateFrom:       'From',
    dateTo:         'To',
    filterHint:     'Enter email, event ID or date range to search logs',
    noResults:      'No results found',
    loading:        'Loading...',
    error:          'Error loading data',
    event:          'Event',
    type:           'Type',
    text:           'Content (HTML)',
    edit:           'Edit',
    save:           'Save',
    saving:         'Saving...',
    saved:          'Saved!',
    cancel:         'Cancel',
    delete:         'Delete',
    confirmDelete:  'Are you sure you want to delete this template?',
    email:          'Email',
    sentAt:         'Sent at',
    prev:           'Previous',
    next:           'Next',
    of:             'of',
    pages:          'pages',
    total:          'Total',
    today:          'Today',
    last7:          'Last 7 days',
    last30:         'Last 30 days',
    typeLabel0:     'Photo delivery',
    typeLabel1:     'Owner notification',
    typeLabel2:     'Welcome / credentials',
    eventId:        'Event ID',
  },
  es: {
    title:          'Emails',
    tabTemplates:   'Plantillas',
    tabLogs:        'Registro de envíos',
    tabQuestions:   'Preguntas',
    search:         'Buscar por email...',
    searchEmail:    'Filtrar por email...',
    dateFrom:       'Desde',
    dateTo:         'Hasta',
    filterHint:     'Introduce email, ID de evento o fechas para buscar en el registro',
    noResults:      'Sin resultados',
    loading:        'Cargando...',
    error:          'Error al cargar datos',
    event:          'Evento',
    type:           'Tipo',
    text:           'Contenido (HTML)',
    edit:           'Editar',
    save:           'Guardar',
    saving:         'Guardando...',
    saved:          '¡Guardado!',
    cancel:         'Cancelar',
    delete:         'Eliminar',
    confirmDelete:  '¿Seguro que quieres eliminar esta plantilla?',
    email:          'Email',
    sentAt:         'Enviado',
    prev:           'Anterior',
    next:           'Siguiente',
    of:             'de',
    pages:          'páginas',
    total:          'Total',
    today:          'Hoy',
    last7:          'Últimos 7 días',
    last30:         'Últimos 30 días',
    typeLabel0:     'Entrega de foto',
    typeLabel1:     'Notificación propietario',
    typeLabel2:     'Bienvenida / credenciales',
    eventId:        'ID Evento',
  },
};

@Component({
  selector: 'app-emails',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './emails.component.html',
  styleUrls: ['./emails.component.scss'],
})
export class EmailsComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);

  lang: 'en' | 'es' = 'en';
  t = (key: string) => TRANSLATIONS[this.lang][key] || key;

  // ── Tabs ─────────────────────────────────────────────────────────────────
  activeTab: 'templates' | 'logs' | 'questions' = 'templates';

  // ── Stats ─────────────────────────────────────────────────────────────────
  stats: any = null;

  // ── Templates ─────────────────────────────────────────────────────────────
  templates:       any[]   = [];
  templatesLoading = false;
  templatesError   = '';
  filterType       = '';
  filterEventId    = '';

  // Template detail/edit
  selectedTemplate: any    = null;
  editMode          = false;
  editText          = '';
  saving            = false;
  savedMsg          = '';

  // ── Logs ──────────────────────────────────────────────────────────────────
  logs:        any[]   = [];
  logsLoading  = false;
  logsError    = '';
  logsTotal    = 0;
  logsPage     = 1;
  logsPages    = 1;
  logsLimit    = 50;
  logEmail     = '';
  logEventId   = '';
  logDateFrom  = '';
  logDateTo    = '';
  logsSearched = false;
  searchTimer: any;

  // ── Questions ─────────────────────────────────────────────────────────────
  questions:       any[]   = [];
  questionsLoading = false;
  questionsError   = '';
  questionsTotal   = 0;
  questionsPage    = 1;
  questionsPages   = 1;

  private apiBase = 'http://localhost:3000/api/v2';

  constructor(private http: HttpClient) {}

  ngOnInit() {
    this.loadStats();
    this.loadTemplates();
  }

  get headers() {
    const token = localStorage.getItem('mpc_token') || '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  // ── Stats ─────────────────────────────────────────────────────────────────
  loadStats() {
    this.http.get<any>(`${this.apiBase}/emails/stats`, { headers: this.headers })
      .subscribe({
        next: res => { this.stats = res.data; this.cdr.markForCheck(); },
        error: () => {},
      });
  }

  // ── Tabs ──────────────────────────────────────────────────────────────────
  setTab(tab: 'templates' | 'logs' | 'questions') {
    this.activeTab = tab;
    if (tab === 'questions' && !this.questions.length) this.loadQuestions();
    this.cdr.markForCheck();
  }

  // ── Templates ─────────────────────────────────────────────────────────────
  loadTemplates() {
    this.templatesLoading = true;
    this.templatesError   = '';
    let params = '?';
    if (this.filterType)    params += `type=${this.filterType}&`;
    if (this.filterEventId) params += `eventId=${this.filterEventId}&`;

    this.http.get<any>(`${this.apiBase}/emails/templates${params}`, { headers: this.headers })
      .subscribe({
        next: res => {
          this.templates        = res.data ?? [];
          this.templatesLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.templatesError   = this.t('error');
          this.templatesLoading = false;
          this.cdr.markForCheck();
        },
      });
  }

  openTemplate(tpl: any) {
    this.selectedTemplate = tpl;
    this.editMode         = false;
    this.editText         = tpl.text;
    this.savedMsg         = '';
    this.cdr.markForCheck();
  }

  closeTemplate() {
    this.selectedTemplate = null;
    this.editMode         = false;
    this.cdr.markForCheck();
  }

  startEdit() {
    this.editMode = true;
    this.editText = this.selectedTemplate.text;
    this.cdr.markForCheck();
  }

  saveTemplate() {
    if (!this.editText.trim()) return;
    this.saving = true;
    const id    = this.selectedTemplate.id;

    this.http.put(`${this.apiBase}/emails/templates/${id}`, { text: this.editText }, { headers: this.headers })
      .subscribe({
        next: () => {
          this.saving                  = false;
          this.savedMsg                = this.t('saved');
          this.editMode                = false;
          this.selectedTemplate.text   = this.editText;
          const idx = this.templates.findIndex(t => t.id === id);
          if (idx >= 0) this.templates[idx].text = this.editText;
          this.cdr.markForCheck();
          setTimeout(() => { this.savedMsg = ''; this.cdr.markForCheck(); }, 2500);
        },
        error: () => {
          this.saving = false;
          this.cdr.markForCheck();
        },
      });
  }

  deleteTemplate(tpl: any) {
    if (!confirm(this.t('confirmDelete'))) return;
    this.http.delete(`${this.apiBase}/emails/templates/${tpl.id}`, { headers: this.headers })
      .subscribe({
        next: () => {
          this.templates = this.templates.filter(t => t.id !== tpl.id);
          if (this.selectedTemplate?.id === tpl.id) this.selectedTemplate = null;
          this.cdr.markForCheck();
        },
      });
  }

  typeLabel(type: number): string {
    return this.t(`typeLabel${type}`) || `Type ${type}`;
  }

  // ── Logs ──────────────────────────────────────────────────────────────────
  onLogSearch() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.logsPage = 1;
      this.loadLogs();
    }, 400);
  }

  loadLogs() {
    if (!this.logEmail && !this.logEventId && !this.logDateFrom && !this.logDateTo) return;
    this.logsLoading  = true;
    this.logsError    = '';
    this.logsSearched = true;

    let params = `?page=${this.logsPage}&limit=${this.logsLimit}`;
    if (this.logEmail)    params += `&email=${encodeURIComponent(this.logEmail)}`;
    if (this.logEventId)  params += `&eventId=${this.logEventId}`;
    if (this.logDateFrom) params += `&dateFrom=${this.logDateFrom}`;
    if (this.logDateTo)   params += `&dateTo=${this.logDateTo}`;

    this.http.get<any>(`${this.apiBase}/emails/logs${params}`, { headers: this.headers })
      .subscribe({
        next: res => {
          this.logs        = res.data  ?? [];
          this.logsTotal   = res.total ?? 0;
          this.logsPages   = res.pages ?? 1;
          this.logsLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.logsError   = this.t('error');
          this.logsLoading = false;
          this.cdr.markForCheck();
        },
      });
  }

  logsPrev() { if (this.logsPage > 1) { this.logsPage--; this.loadLogs(); } }
  logsNext() { if (this.logsPage < this.logsPages) { this.logsPage++; this.loadLogs(); } }

  // ── Questions ─────────────────────────────────────────────────────────────
  loadQuestions() {
    this.questionsLoading = true;
    this.questionsError   = '';

    this.http.get<any>(`${this.apiBase}/emails/questions?page=${this.questionsPage}&limit=50`, { headers: this.headers })
      .subscribe({
        next: res => {
          this.questions        = res.data  ?? [];
          this.questionsTotal   = res.total ?? 0;
          this.questionsPages   = res.pages ?? 1;
          this.questionsLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.questionsError   = this.t('error');
          this.questionsLoading = false;
          this.cdr.markForCheck();
        },
      });
  }

  qPrev() { if (this.questionsPage > 1) { this.questionsPage--; this.loadQuestions(); } }
  qNext() { if (this.questionsPage < this.questionsPages) { this.questionsPage++; this.loadQuestions(); } }
}