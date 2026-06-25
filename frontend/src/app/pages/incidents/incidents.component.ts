import { Component, OnInit, OnDestroy, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { ActivatedRoute } from '@angular/router';
import { Subscription } from 'rxjs';

type Lang = 'en' | 'es';

const TRANSLATIONS: Record<Lang, Record<string, string>> = {
  en: {
    title: 'Incidents',
    loading: 'Loading...',
    error: 'Error loading incidents',
    searchPlaceholder: 'Search by comment, user or code...',
    totalTickets: 'tickets',
    new: 'New',
    pending: 'Pending',
    closed: 'Closed',
    all: 'All',
    status: 'Status',
    allStatuses: 'All statuses',
    status0: '🔴 New',
    status1: '🟡 Pending',
    status2: '🟢 Closed',
    id: '#',
    booth: 'Booth',
    user: 'User',
    message: 'Message',
    date: 'Date',
    msgs: 'Msgs',
    open: 'Open',
    back: '← Back',
    incident: 'Incident',
    datetime: 'Date/Time',
    originalMessage: 'Original message',
    changeStatus: 'Change status:',
    noMessages: 'No messages yet. Be the first to reply.',
    conversation: 'Conversation',
    messages: 'messages',
    replyPlaceholder: 'Write your reply...',
    sendReply: 'Send reply',
    sending: 'Sending...',
    ctrlEnterHint: 'Ctrl+Enter to send',
  },
  es: {
    title: 'Incidencias',
    loading: 'Cargando...',
    error: 'Error cargando incidencias',
    searchPlaceholder: 'Buscar por comentario, usuario o código...',
    totalTickets: 'tickets',
    new: 'Nuevo',
    pending: 'Pendiente',
    closed: 'Cerrado',
    all: 'Todos',
    status: 'Estado',
    allStatuses: 'Todos los estados',
    status0: '🔴 Nuevo',
    status1: '🟡 Pendiente',
    status2: '🟢 Cerrado',
    id: '#',
    booth: 'Cabina',
    user: 'Usuario',
    message: 'Mensaje',
    date: 'Fecha',
    msgs: 'Msgs',
    open: 'Abrir',
    back: '← Volver',
    incident: 'Incidencia',
    datetime: 'Fecha/Hora',
    originalMessage: 'Mensaje original',
    changeStatus: 'Cambiar estado:',
    noMessages: 'Sin mensajes aún. Sé el primero en responder.',
    conversation: 'Conversación',
    messages: 'mensajes',
    replyPlaceholder: 'Escribe tu respuesta...',
    sendReply: 'Enviar respuesta',
    sending: 'Enviando...',
    ctrlEnterHint: 'Ctrl+Enter para enviar',
  },
};

// === INTERFACES ===
interface SortState {
  column: string;
  direction: 'asc' | 'desc';
}

@Component({
  selector: 'app-incidents',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './incidents.component.html',
  styleUrls: ['./incidents.component.scss'],
})
export class IncidentsComponent implements OnInit, OnDestroy {
  private cdr = inject(ChangeDetectorRef);

  items: any[]  = [];
  total = 0; page = 1; limit = 50; pages = 1;
  search = ''; filterStatus = '';
  loading = false; errorMsg = '';
  searchTimer: any;

  selected: any     = null;
  detailLoading     = false;
  newComment        = '';
  sendingComment    = false;
  updatingStatus    = false;

  counts = { nuevo: 0, pendiente: 0, cerrado: 0 };

  private sub = new Subscription();
  lang: Lang = 'en';
  t = (key: string) => TRANSLATIONS[this.lang][key] || key;
  private api = 'http://localhost:3000/api/v2';

  // === ORDENACIÓN ===
  sortState: SortState = { column: '', direction: 'asc' };

  columns: { key: string; label: string; sortable: boolean; type?: 'text' | 'date' | 'number' | 'status' }[] = [
    { key: 'id', label: '', sortable: true, type: 'number' },
    { key: 'status', label: '', sortable: true, type: 'status' },
    { key: 'boothName', label: '', sortable: true },
    { key: 'user', label: '', sortable: true },
    { key: 'coment', label: '', sortable: true },
    { key: 'datetime', label: '', sortable: true, type: 'date' },
    { key: 'commentCount', label: '', sortable: true, type: 'number' },
  ];

  constructor(private http: HttpClient, private route: ActivatedRoute) {}

  ngOnInit() {
    const resolved = this.route.snapshot.data['initial'];
    if (resolved && !resolved.error && resolved.data?.length) {
      this.items  = resolved.data;
      this.total  = resolved.total;
      this.pages  = resolved.pages;
      if (resolved.counts) this.counts = resolved.counts;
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

  fetch() {
    this.loading  = true;
    this.errorMsg = '';
    const p = `?page=${this.page}&limit=${this.limit}`
      + `&search=${encodeURIComponent(this.search)}`
      + (this.filterStatus !== '' ? `&status=${this.filterStatus}` : '');

    this.http.get<any>(this.api + '/incidents' + p, { headers: this.headers }).subscribe({
      next: res => {
        this.items   = res.data   ?? [];
        this.total   = res.total  ?? 0;
        this.pages   = res.pages  ?? 1;
        if (res.counts) this.counts = res.counts;
        this.loading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMsg = this.t('error') + ' (' + (err.status || 'network') + ')';
        this.loading  = false;
        this.cdr.markForCheck();
      }
    });
  }

  // ========== ORDENACIÓN ==========

  toggleSort(columnKey: string) {
    if (this.sortState.column === columnKey) {
      this.sortState.direction = this.sortState.direction === 'asc' ? 'desc' : 'asc';
    } else {
      this.sortState = { column: columnKey, direction: 'asc' };
    }
    this.applySort();
    this.cdr.markForCheck();
  }

  applySort() {
    const { column, direction } = this.sortState;
    if (!column) return;

    const colDef = this.columns.find(c => c.key === column);

    this.items = [...this.items].sort((a, b) => {
      let valA = this.getSortValue(a, column);
      let valB = this.getSortValue(b, column);

      if (valA == null && valB == null) return 0;
      if (valA == null) return direction === 'asc' ? -1 : 1;
      if (valB == null) return direction === 'asc' ? 1 : -1;

      if (colDef?.type === 'date') {
        const dateA = new Date(valA).getTime();
        const dateB = new Date(valB).getTime();
        return direction === 'asc' ? dateA - dateB : dateB - dateA;
      }

      if (colDef?.type === 'number') {
        const numA = Number(valA) || 0;
        const numB = Number(valB) || 0;
        return direction === 'asc' ? numA - numB : numB - numA;
      }

      const strA = String(valA).toLowerCase();
      const strB = String(valB).toLowerCase();
      if (strA < strB) return direction === 'asc' ? -1 : 1;
      if (strA > strB) return direction === 'asc' ? 1 : -1;
      return 0;
    });
  }

  getSortValue(item: any, column: string): any {
    switch (column) {
      case 'boothName': return item.boothName || '';
      case 'status': return item.status;
      default: return item[column];
    }
  }

  // ========== BÚSQUEDA / FILTROS / PAGINACIÓN ==========

  onSearch() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => { this.page = 1; this.fetch(); }, 400);
  }

  onFilter() { this.page = 1; this.fetch(); }
  prevPage() { if (this.page > 1)          { this.page--; this.fetch(); } }
  nextPage() { if (this.page < this.pages) { this.page++; this.fetch(); } }

  openItem(item: any) {
    this.selected      = null;
    this.detailLoading = true;
    this.newComment    = '';
    this.cdr.markForCheck();

    this.http.get<any>(this.api + '/incidents/' + item.id, { headers: this.headers }).subscribe({
      next: res => {
        this.selected      = res.data;
        this.detailLoading = false;
        this.cdr.markForCheck();
      },
      error: err => {
        this.errorMsg      = this.t('error') + ' (' + (err.status || 'network') + ')';
        this.detailLoading = false;
        this.cdr.markForCheck();
      }
    });
  }

  closeDetail() { this.selected = null; this.cdr.markForCheck(); }

  setStatus(status: number) {
    if (!this.selected) return;
    this.updatingStatus = true;
    this.http.patch<any>(
      this.api + '/incidents/' + this.selected.id,
      { status },
      { headers: this.headers }
    ).subscribe({
      next: () => {
        this.selected.status      = status;
        this.selected.statusLabel = this.statusLabel(status);
        this.updatingStatus       = false;
        this.cdr.markForCheck();
        this.fetch();
      },
      error: () => { this.updatingStatus = false; this.cdr.markForCheck(); }
    });
  }

  sendComment() {
    if (!this.newComment.trim() || !this.selected) return;
    this.sendingComment = true;

    this.http.post<any>(
      this.api + '/incidents/' + this.selected.id + '/comments',
      { coment: this.newComment.trim(), user: 'superadmin' },
      { headers: this.headers }
    ).subscribe({
      next: () => {
        this.http.get<any>(this.api + '/incidents/' + this.selected.id, { headers: this.headers }).subscribe({
          next: res => {
            this.selected       = res.data;
            this.newComment     = '';
            this.sendingComment = false;
            this.cdr.markForCheck();
          }
        });
      },
      error: () => { this.sendingComment = false; this.cdr.markForCheck(); }
    });
  }

  statusLabel(s: number): string {
    return this.t(`status${s}`) ?? 'Desconocido';
  }

  statusClass(s: number): string {
    return ['status-nuevo', 'status-pendiente', 'status-cerrado'][s] ?? '';
  }

  timeAgo(dt: string): string {
    const mins = Math.floor((Date.now() - new Date(dt).getTime()) / 60000);
    if (mins < 1)    return 'ahora';
    if (mins < 60)   return mins + 'min';
    if (mins < 1440) return Math.floor(mins / 60) + 'h';
    return Math.floor(mins / 1440) + 'd';
  }
}