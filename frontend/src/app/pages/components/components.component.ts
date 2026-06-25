// components.component.ts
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
    back:                '← Back',
    detailHeaderSN:      'S/N:',
    type:                'Type',
    brandModel:          'Brand / Model',
    description:         'Description',
    entryDate:           'Entry Date',
    ownerAssignmentDate: 'Owner Assignment Date',
    assignedBooth:       'Assigned Booth',
    owner:               'Owner',
    optional:            'Optional',
    yes:                 'Yes',
    no:                  'No',
    clinicalHistory:     'Service History',
    date:                'Date',
    comment:             'Comment',
    noHistory:           'No history recorded',
    loading:             'Loading...',
    title:               'Components',
    totalPieces:         'pieces',
    searchPlaceholder:   'Search by serial number...',
    warehouse:           'Warehouse',
    installed:           'Installed',
    retired:             'Retired',
    stock:               'Stock',
    allStatuses:         'All statuses',
    status0:             'Warehouse',
    status1:             'Installed',
    status2:             'Retired',
    status3:             'Stock',
    allTypes:            'All types',
    serialNumber:        'Serial Number',
    entry:               'Entry',
    view:                'View',
    prev:                '← Prev',
    next:                'Next →',
    error:               'Error loading data',
    addNew:              'Add New Component',
    addTitle:            'Add New Component',
    save:                'Save',
    cancel:              'Cancel',
    saving:              'Saving...',
    snRequired:          'S/N and Type are required',
    snExists:            'This serial number already exists',
  },
  es: {
    back:                '← Volver',
    detailHeaderSN:      'S/N:',
    type:                'Tipo',
    brandModel:          'Marca / Modelo',
    description:         'Descripción',
    entryDate:           'Fecha entrada',
    ownerAssignmentDate: 'Fecha asignación owner',
    assignedBooth:       'Cabina asignada',
    owner:               'Propietario',
    optional:            'Opcional',
    yes:                 'Sí',
    no:                  'No',
    clinicalHistory:     'Historial clínico',
    date:                'Fecha',
    comment:             'Comentario',
    noHistory:           'Sin historial registrado',
    loading:             'Cargando...',
    title:               'Componentes',
    totalPieces:         'piezas',
    searchPlaceholder:   'Buscar número de serie...',
    warehouse:           'Almacén',
    installed:           'Instalados',
    retired:             'Baja',
    stock:               'Stock',
    allStatuses:         'Todos los estados',
    status0:             'Almacén',
    status1:             'Instalado',
    status2:             'Baja',
    status3:             'Stock',
    allTypes:            'Todos los tipos',
    serialNumber:        'Nº Serie',
    entry:               'Entrada',
    view:                'Ver',
    prev:                '← Anterior',
    next:                'Siguiente →',
    error:               'Error al cargar datos',
    addNew:              'Añadir Componente',
    addTitle:            'Añadir Nuevo Componente',
    save:                'Guardar',
    cancel:              'Cancelar',
    saving:              'Guardando...',
    snRequired:          'S/N y Tipo son obligatorios',
    snExists:            'Este número de serie ya existe',
  }
};

interface SortState {
  column: string;
  direction: 'asc' | 'desc';
}

@Component({
  selector: 'app-components',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './components.component.html',
  styleUrls: ['./components.component.scss'],
})
export class ComponentsComponent implements OnInit, OnDestroy {
  private cdr = inject(ChangeDetectorRef);

  items: any[]   = [];
  types: any[]   = [];
  stats: any     = null;
  total  = 0; page = 1; limit = 50; pages = 1;
  search = ''; filterStatus = ''; filterType = '';
  loading = false; errorMsg = '';
  searchTimer: any;
  selected: any     = null;
  detailLoading     = false;

  // ✅ NUEVO: Formulario de añadir componente
  showAddForm = false;
  newComponent = {
    serialnumber: '',
    type: '',
    status: 0,
    optional: false,
  };
  adding = false;
  addMsg = '';

  lang: Lang = 'en';
  t = (key: string) => TRANSLATIONS[this.lang][key] || key;

  private sub       = new Subscription();
  private api       = environment.apiUrl;

  readonly STATUS_LABELS: Record<number, string> = {
    0: 'Almacén', 1: 'Instalado', 2: 'Baja', 3: 'Stock'
  };
  readonly STATUS_CLASS: Record<number, string> = {
    0: 'status-almacen', 1: 'status-instalado', 2: 'status-baja', 3: 'status-stock'
  };

  sortState: SortState = { column: '', direction: 'asc' };

  columns: { key: string; label: string; sortable: boolean; type?: 'text' | 'date' | 'number' | 'status' }[] = [
    { key: 'serialnumber', label: '', sortable: true },
    { key: 'typeName', label: '', sortable: true },
    { key: 'brandModel', label: '', sortable: true },
    { key: 'status', label: '', sortable: true, type: 'status' },
    { key: 'boothName', label: '', sortable: true },
    { key: 'dataEntrada', label: '', sortable: true, type: 'date' },
  ];

  constructor(private http: HttpClient, private route: ActivatedRoute) {}

  ngOnInit() {
    const resolved = this.route.snapshot.data['initial'];
    if (resolved && !resolved.error && resolved.data?.length) {
      this.items = resolved.data;
      this.total = resolved.total;
      this.pages = resolved.pages;
      this.cdr.markForCheck();
    } else {
      this.fetch();
    }
    this.loadTypes();
    this.loadStats();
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
      + (this.filterStatus !== '' ? `&status=${this.filterStatus}` : '')
      + (this.filterType   !== '' ? `&type=${this.filterType}`     : '');

    this.http.get<any>(this.api + '/components' + p, { headers: this.headers }).subscribe({
      next: res => {
        this.items   = res.data  ?? [];
        this.total   = res.total ?? 0;
        this.pages   = res.pages ?? 1;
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

  loadTypes() {
    this.http.get<any>(this.api + '/components/types', { headers: this.headers }).subscribe({
      next: res => { this.types = res.data ?? []; this.cdr.markForCheck(); },
      error: ()  => {}
    });
  }

  loadStats() {
    this.http.get<any>(this.api + '/components/stats', { headers: this.headers }).subscribe({
      next: res => { this.stats = res.data ?? null; this.cdr.markForCheck(); },
      error: ()  => {}
    });
  }

  // ========== ADD NEW COMPONENT ==========

  startAdd() {
    this.showAddForm = true;
    this.newComponent = { serialnumber: '', type: '', status: 0, optional: false };
    this.addMsg = '';
    this.cdr.markForCheck();
  }

  cancelAdd() {
    this.showAddForm = false;
    this.cdr.markForCheck();
  }

  submitAdd() {
    if (!this.newComponent.serialnumber || !this.newComponent.type) {
      this.addMsg = this.t('snRequired');
      this.cdr.markForCheck();
      return;
    }

    this.adding = true;
    this.addMsg = '';

    this.http.post<any>(this.api + '/components', this.newComponent, { headers: this.headers }).subscribe({
      next: () => {
        this.adding = false;
        this.showAddForm = false;
        this.fetch();
        this.loadStats();
        this.cdr.markForCheck();
      },
      error: (err) => {
        this.adding = false;
        this.addMsg = err.error?.error?.message || this.t('error');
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
      case 'typeName': return item.type?.name || '';
      case 'brandModel': return `${item.type?.marca || ''} ${item.type?.model || ''}`.trim();
      case 'status': return item.status;
      case 'boothName': return item.boothName || '';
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
    this.cdr.markForCheck();

    this.http.get<any>(this.api + '/components/' + item.serialnumber, { headers: this.headers }).subscribe({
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

  statusLabel(s: number): string { return this.STATUS_LABELS[s] ?? 'Desconocido'; }
  statusClass(s: number): string { return this.STATUS_CLASS[s]  ?? ''; }

  statCount(status: number): number {
    if (!this.stats?.byStatus) return 0;
    return this.stats.byStatus.find((s: any) => s.status === status)?.total ?? 0;
  }

}