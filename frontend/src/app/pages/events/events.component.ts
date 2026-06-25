import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';

const T: Record<string, Record<string, string>> = {
  en: {
    title:        'Events',
    total:        'Total events',
    search:       'Search by title, name or hashtag...',
    all:          'All',
    visible:      'Visible',
    hidden:       'Hidden',
    col_title:    'Title',
    col_owner:    'Owner',
    col_date:     'Date',
    col_booths:   'Booths',
    col_status:   'Status',
    col_actions:  'Actions',
    status_on:    'Visible',
    status_off:   'Hidden',
    status_trash: 'Trashed',
    view:         'View',
    loading:      'Loading...',
    error:        'Error loading events',
    prev:         'Previous',
    next:         'Next',
    of:           'of',
    pages:        'pages',
    back:         'Back to list',
    tab_info:     'Info',
    tab_booths:   'Booths',
    tab_frames:   'Frames',
    tab_stats:    'Stats',
    owner:        'Owner',
    email:        'Email',
    hashtag:      'Hashtag',
    private:      'Private',
    autocreated:  'Auto-created',
    lastPhoto:    'Last photo',
    yes:          'Yes',
    no:           'No',
    panic:        '🚨 Hide gallery',
    unpanic:      '✅ Show gallery',
    trash:        '🗑 Trash event',
    photos:       'Photos taken',
    shares:       'Shares',
    errors:       'Errors',
    noFrames:     'No frames uploaded',
    noBooths:     'No booths assigned',
    frame:        'Frame',
    collage:      'Collage',
    confirm_trash:'Are you sure? This will hide the event and mark it as trashed.',
    confirm_hide: 'This will hide the public gallery immediately.',
  },
  es: {
    title:        'Eventos',
    total:        'Total eventos',
    search:       'Buscar por título, nombre o hashtag...',
    all:          'Todos',
    visible:      'Visibles',
    hidden:       'Ocultos',
    col_title:    'Título',
    col_owner:    'Propietario',
    col_date:     'Fecha',
    col_booths:   'Máquinas',
    col_status:   'Estado',
    col_actions:  'Acciones',
    status_on:    'Visible',
    status_off:   'Oculto',
    status_trash: 'Eliminado',
    view:         'Ver',
    loading:      'Cargando...',
    error:        'Error al cargar eventos',
    prev:         'Anterior',
    next:         'Siguiente',
    of:           'de',
    pages:        'páginas',
    back:         'Volver al listado',
    tab_info:     'Info',
    tab_booths:   'Máquinas',
    tab_frames:   'Marcos',
    tab_stats:    'Estadísticas',
    owner:        'Propietario',
    email:        'Email',
    hashtag:      'Hashtag',
    private:      'Privado',
    autocreated:  'Auto-creado',
    lastPhoto:    'Última foto',
    yes:          'Sí',
    no:           'No',
    panic:        '🚨 Ocultar galería',
    unpanic:      '✅ Mostrar galería',
    trash:        '🗑 Eliminar evento',
    photos:       'Fotos tomadas',
    shares:       'Compartidos',
    errors:       'Errores',
    noFrames:     'Sin marcos subidos',
    noBooths:     'Sin máquinas asignadas',
    frame:        'Marco',
    collage:      'Collage',
    confirm_trash:'¿Seguro? Esto ocultará el evento y lo marcará como eliminado.',
    confirm_hide: 'Esto ocultará la galería pública inmediatamente.',
  },
};

// === INTERFACES ===
interface SortState {
  column: string;
  direction: 'asc' | 'desc';
}

@Component({
  selector: 'app-events',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './events.component.html',
  styleUrls: ['./events.component.scss'],
})
export class EventsComponent implements OnInit {
  private http = inject(HttpClient);
  private cdr  = inject(ChangeDetectorRef);

  lang: 'en' | 'es' = 'en';
  t = (k: string) => T[this.lang][k] || k;

  // List state
  events:   any[] = [];
  total     = 0;
  page      = 1;
  limit     = 25;
  pages     = 1;
  search    = '';
  filter    = '';
  loading   = false;
  errorMsg  = '';
  searchTimer: any;

  // Detail state
  selected:      any    = null;
  detailTab:     string = 'info';
  detailLoading  = false;
  eventStats:    any    = null;

  private apiBase = 'http://localhost:3000/api/v2';

  // === ORDENACIÓN ===
  sortState: SortState = { column: '', direction: 'asc' };

  columns: { key: string; label: string; sortable: boolean; type?: 'text' | 'date' | 'number' | 'status' }[] = [
    { key: 'title', label: '', sortable: true },
    { key: 'owner', label: '', sortable: true },
    { key: 'start_date', label: '', sortable: true, type: 'date' },
    { key: 'boothCount', label: '', sortable: true, type: 'number' },
    { key: 'status', label: '', sortable: true, type: 'status' },
  ];

  ngOnInit() { this.fetchEvents(); }

  get headers() {
    const token = localStorage.getItem('mpc_token') || '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  fetchEvents() {
    this.loading  = true;
    this.errorMsg = '';
    let params = `?page=${this.page}&limit=${this.limit}&search=${encodeURIComponent(this.search)}`;
    if (this.filter !== '') params += `&available=${this.filter}`;

    this.http.get<any>(`${this.apiBase}/events${params}`, { headers: this.headers })
      .subscribe({
        next: res => {
          this.events  = res.data;
          this.total   = res.total;
          this.pages   = res.pages;
          this.loading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.errorMsg = this.t('error');
          this.loading  = false;
          this.cdr.markForCheck();
        },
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

    this.events = [...this.events].sort((a, b) => {
      let valA = this.getSortValue(a, column);
      let valB = this.getSortValue(b, column);

      if (valA == null && valB == null) return 0;
      if (valA == null) return direction === 'asc' ? -1 : 1;
      if (valB == null) return direction === 'asc' ? 1 : -1;

      if (colDef?.type === 'date') {
        const dateA = Number(valA) > 1e12 ? Number(valA) : Number(valA) * 1000;
        const dateB = Number(valB) > 1e12 ? Number(valB) : Number(valB) * 1000;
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
      case 'owner': return item.owner?.name || '';
      case 'status':
        if (item.trashed === 1) return 'trashed';
        return item.available === 1 ? 'visible' : 'hidden';
      default: return item[column];
    }
  }

  // ========== BÚSQUEDA / FILTROS / PAGINACIÓN ==========

  onSearch() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => { this.page = 1; this.fetchEvents(); }, 400);
  }

  setFilter(f: string) { this.filter = f; this.page = 1; this.fetchEvents(); }
  prevPage() { if (this.page > 1) { this.page--; this.fetchEvents(); } }
  nextPage() { if (this.page < this.pages) { this.page++; this.fetchEvents(); } }

  // ── DETAIL ──────────────────────────────────────────────────────────────────
  openEvent(ev: any) {
    this.selected      = null;
    this.detailLoading = true;
    this.detailTab     = 'info';
    this.eventStats    = null;

    this.http.get<any>(`${this.apiBase}/events/${ev.id}`, { headers: this.headers })
      .subscribe({
        next: res => {
          this.selected      = res;
          this.detailLoading = false;
          this.cdr.markForCheck();
        },
        error: () => { this.detailLoading = false; this.cdr.markForCheck(); },
      });
  }

  closeDetail() { this.selected = null; this.cdr.markForCheck(); }

  selectTab(tab: string) {
    this.detailTab = tab;
    if (tab === 'stats' && !this.eventStats) this.loadStats();
    this.cdr.markForCheck();
  }

  loadStats() {
    const id = this.selected.event.id;
    this.http.get<any>(`${this.apiBase}/events/${id}/stats`, { headers: this.headers })
      .subscribe({ next: res => { this.eventStats = res; this.cdr.markForCheck(); } });
  }

  // ── PANIC BUTTON ─────────────────────────────────────────────────────────────
  toggleAvailable() {
    const id  = this.selected.event.id;
    const msg = this.selected.event.available === 1 ? this.t('confirm_hide') : '';
    if (msg && !confirm(msg)) return;

    this.http.patch(`${this.apiBase}/events/${id}/toggle-available`, {}, { headers: this.headers })
      .subscribe({
        next: (res: any) => {
          this.selected.event.available = res.available;
          const idx = this.events.findIndex(e => e.id === id);
          if (idx >= 0) this.events[idx].available = res.available;
          this.cdr.markForCheck();
        },
      });
  }

  // ── TRASH ────────────────────────────────────────────────────────────────────
  trashEvent() {
    if (!confirm(this.t('confirm_trash'))) return;
    const id = this.selected.event.id;
    this.http.patch(`${this.apiBase}/events/${id}/trash`, {}, { headers: this.headers })
      .subscribe({
        next: () => {
          this.selected.event.trashed   = 1;
          this.selected.event.available = 0;
          const idx = this.events.findIndex(e => e.id === id);
          if (idx >= 0) { this.events[idx].trashed = 1; this.events[idx].available = 0; }
          this.cdr.markForCheck();
        },
      });
  }

  // ── HELPERS ──────────────────────────────────────────────────────────────────
  formatDate(ts: number | null): string {
    if (!ts) return '—';
    const d = ts > 1e12 ? new Date(ts) : new Date(ts * 1000);
    return d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
  }

  get maxBar(): number {
    if (!this.eventStats?.byDay?.length) return 1;
    return Math.max(...this.eventStats.byDay.map((d: any) => d.count));
  }}