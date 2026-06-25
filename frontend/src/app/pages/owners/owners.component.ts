// owners.component.ts 
import { Component, OnInit, ChangeDetectorRef, inject } from '@angular/core';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { HttpClient, HttpHeaders } from '@angular/common/http';
import { Router, ActivatedRoute } from '@angular/router';
import { LangService } from '../../services/lang.service';
import { AuthService } from '../../services/auth.service';
import { OwnersResolvedData } from './owners.resolver';
import { environment } from '../../../environments/environment';

const TRANSLATIONS: Record<string, Record<string, string>> = {
  en: {
    title:         'Owners',
    myProfile:     'My Profile',
    search:        'Search by name, email or code...',
    totalOwners:   'Total owners',
    name:          'Name / Company',
    email:         'Email',
    code:          'Code',
    booths:        'Booths',
    distributor:   'Distributor',
    status:        'Status',
    actions:       'Actions',
    active:        'Active',
    suspended:     'Suspended',
    noLogin:       'No login',
    view:          'View',
    loading:       'Loading...',
    error:         'Error loading owners',
    prev:          'Previous',
    next:          'Next',
    of:            'of',
    pages:         'pages',
    profile:       'Profile',
    credentials:   'Credentials',
    fleet:         'Fleet',
    performance:   'Performance',
    suspend:       'Suspend account',
    activate:      'Activate account',
    resetPwd:      'Reset password',
    newPwd:        'New password',
    confirm:       'Confirm',
    cancel:        'Cancel',
    loginAs:       'Login as this owner',
    addBooth:      'Add booth',
    remove:        'Remove',
    online:        'Online',
    offline:       'Offline',
    photosMonth:   'Photos / month',
    noBooths:      'No booths assigned',
    boothId:       'Booth serial / ID',
    back:          'Back to list',
    saving:        'Saving...',
    saved:         'Saved!',
    editProfile:   'Edit Profile',
    saveProfile:   'Save Profile',
    address:       'Address',
    city:          'City',
    state:         'State',
    postalCode:    'Postal Code',
    country:       'Country',
    contact:       'Contact',
    companyName:   'Company Name',
    contactName:   'Contact Name',
    phone:         'Phone',
  },
  es: {
    title:         'Propietarios',
    myProfile:     'Mi Perfil',
    search:        'Buscar por nombre, email o código...',
    totalOwners:   'Total propietarios',
    name:          'Nombre / Empresa',
    email:         'Email',
    code:          'Código',
    booths:        'Máquinas',
    distributor:   'Distribuidor',
    status:        'Estado',
    actions:       'Acciones',
    active:        'Activo',
    suspended:     'Suspendido',
    noLogin:       'Sin login',
    view:          'Ver',
    loading:       'Cargando...',
    error:         'Error al cargar propietarios',
    prev:          'Anterior',
    next:          'Siguiente',
    of:            'de',
    pages:         'páginas',
    profile:       'Perfil',
    credentials:   'Credenciales',
    fleet:         'Flota',
    performance:   'Rendimiento',
    suspend:       'Suspender cuenta',
    activate:      'Activar cuenta',
    resetPwd:      'Resetear contraseña',
    newPwd:        'Nueva contraseña',
    confirm:       'Confirmar',
    cancel:        'Cancelar',
    loginAs:       'Entrar como este propietario',
    addBooth:      'Añadir máquina',
    remove:        'Quitar',
    online:        'Online',
    offline:       'Offline',
    photosMonth:   'Fotos / mes',
    noBooths:      'Sin máquinas asignadas',
    boothId:       'Serie / ID de máquina',
    back:          'Volver al listado',
    saving:        'Guardando...',
    saved:         '¡Guardado!',
    editProfile:   'Editar Perfil',
    saveProfile:   'Guardar Perfil',
    address:       'Dirección',
    city:          'Ciudad',
    state:         'Provincia',
    postalCode:    'Código Postal',
    country:       'País',
    contact:       'Contacto',
    companyName:   'Nombre Empresa',
    contactName:   'Nombre Contacto',
    phone:         'Teléfono',
  },
};

@Component({
  selector: 'app-owners',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './owners.component.html',
  styleUrls: ['./owners.component.scss'],
})
export class OwnersComponent implements OnInit {
  private cdr = inject(ChangeDetectorRef);
  public auth = inject(AuthService);

  lang: 'en' | 'es' = 'en';
  t = (key: string) => TRANSLATIONS[this.lang][key] || key;
  setLang(l: 'en' | 'es') { this.lang = l; this.cdr.markForCheck(); }

  // List state
  owners:      any[]   = [];
  total        = 0;
  page         = 1;
  limit        = 20;
  pages        = 1;
  search       = '';
  loading      = false;
  errorMsg     = '';
  searchTimer: any;

  // Detail state
  selectedOwner: any   = null;
  detailTab:     string = 'profile';
  detailLoading  = false;
  ownerStats:    any   = null;

  // Password reset
  showPwdForm   = false;
  newPassword   = '';
  pwdSaving     = false;
  pwdMsg        = '';

  // Add booth
  showAddBooth  = false;
  newBoothId    = '';
  boothSaving   = false;

  // Owner profile edit mode
  isEditingProfile = false;
  profileSaving    = false;
  profileSaved     = false;
  profileError     = '';

  editForm: any = {
    name: '',
    App_email: '',
    address: '',
    city: '',
    state: '',
    code: '',
    country: '',
    CLD_companyName: '',
    CLD_contactName: '',
    CLD_phone: '',
  };

  private apiBase = environment.apiUrl;

  constructor(
    private http: HttpClient,
    private router: Router,
    private route: ActivatedRoute,
    public langService: LangService,
  ) {}

  ngOnInit() {
    const resolved = this.route.snapshot.data['initial'] as OwnersResolvedData | undefined;

    if (resolved) {
      this.owners  = resolved.data ?? [];
      this.total   = resolved.total ?? 0;
      this.pages   = resolved.pages ?? 1;
      this.loading = false;

      if (resolved.error) {
        this.errorMsg = this.t('error');
      }
      this.cdr.markForCheck();
    } else {
      this.fetchOwners();
    }

    // Si es Owner, cargar automáticamente su perfil
    if (this.isOwnerRole()) {
      this.loadOwnerProfile();
    }
  }

  get headers() {
    const token = localStorage.getItem('mpc_token') || '';
    return new HttpHeaders({ Authorization: `Bearer ${token}` });
  }

  isOwnerRole(): boolean {
    return this.auth.hasRole('owner');
  }

  getOwnerInitials(name: string): string {
    if (!name) return '?';
    return name.split(' ').map(n => n[0]).join('').toUpperCase().slice(0, 2);
  }

  loadOwnerProfile() {
    this.detailLoading = true;
    const userId = this.auth.currentUser()?.id;
    
    if (!userId) {
      this.detailLoading = false;
      this.errorMsg = 'No user ID found';
      this.cdr.markForCheck();
      return;
    }

    this.http.get<any>(`${this.apiBase}/owners/${userId}`, { headers: this.headers })
      .subscribe({
        next: res => {
          this.selectedOwner = res;
          this.detailLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.detailLoading = false;
          this.errorMsg = this.t('error');
          this.cdr.markForCheck();
        },
      });
  }

  startEditProfile() {
    this.isEditingProfile = true;
    this.profileSaved = false;
    this.profileError = '';
    
    this.editForm = {
      name: this.selectedOwner?.owner?.name || '',
      App_email: this.selectedOwner?.owner?.App_email || '',
      address: this.selectedOwner?.address?.address || '',
      city: this.selectedOwner?.address?.city || '',
      state: this.selectedOwner?.address?.state || '',
      code: this.selectedOwner?.address?.code || '',
      country: this.selectedOwner?.address?.country || '',
      CLD_companyName: this.selectedOwner?.address?.CLD_companyName || '',
      CLD_contactName: this.selectedOwner?.address?.CLD_contactName || '',
      CLD_phone: this.selectedOwner?.address?.CLD_phone || '',
    };
    
    this.cdr.markForCheck();
  }

  cancelEditProfile() {
    this.isEditingProfile = false;
    this.profileError = '';
    this.cdr.markForCheck();
  }

  saveProfile() {
    this.profileSaving = true;
    this.profileError = '';
    this.profileSaved = false;
    
    const userId = this.auth.currentUser()?.id;
    
    if (!userId) {
      this.profileError = 'No user ID found';
      this.profileSaving = false;
      this.cdr.markForCheck();
      return;
    }

    this.http.patch<any>(`${this.apiBase}/owners/${userId}`, this.editForm, { headers: this.headers })
      .subscribe({
        next: (res) => {
          this.profileSaving = false;
          this.profileSaved = true;
          this.isEditingProfile = false;
          
          if (this.selectedOwner) {
            this.selectedOwner.owner.name = res.owner?.name || this.editForm.name;
            this.selectedOwner.owner.App_email = res.owner?.App_email || this.editForm.App_email;
            if (this.selectedOwner.address) {
              this.selectedOwner.address.address = res.address?.address || this.editForm.address;
              this.selectedOwner.address.city = res.address?.city || this.editForm.city;
              this.selectedOwner.address.state = res.address?.state || this.editForm.state;
              this.selectedOwner.address.code = res.address?.code || this.editForm.code;
              this.selectedOwner.address.country = res.address?.country || this.editForm.country;
              this.selectedOwner.address.CLD_companyName = res.address?.CLD_companyName || this.editForm.CLD_companyName;
              this.selectedOwner.address.CLD_contactName = res.address?.CLD_contactName || this.editForm.CLD_contactName;
              this.selectedOwner.address.CLD_phone = res.address?.CLD_phone || this.editForm.CLD_phone;
            }
          }
          
          this.cdr.markForCheck();
          
          setTimeout(() => {
            this.profileSaved = false;
            this.cdr.markForCheck();
          }, 3000);
        },
        error: (err) => {
          this.profileSaving = false;
          this.profileError = err.error?.error?.message || this.t('error');
          this.cdr.markForCheck();
        },
      });
  }

  fetchOwners() {
    this.loading  = true;
    this.errorMsg = '';
    const params = `?page=${this.page}&limit=${this.limit}&search=${encodeURIComponent(this.search)}`;
    this.http.get<any>(`${this.apiBase}/owners${params}`, { headers: this.headers })
      .subscribe({
        next: res => {
          this.owners  = res.data ?? [];
          this.total   = res.total ?? 0;
          this.pages   = res.pages ?? 1;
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

  onSearch() {
    clearTimeout(this.searchTimer);
    this.searchTimer = setTimeout(() => {
      this.page = 1;
      this.fetchOwners();
    }, 400);
  }

  prevPage() { if (this.page > 1) { this.page--; this.fetchOwners(); } }
  nextPage() { if (this.page < this.pages) { this.page++; this.fetchOwners(); } }

  openOwner(owner: any) {
    this.selectedOwner = null;
    this.detailLoading = true;
    this.detailTab     = 'profile';
    this.ownerStats    = null;
    this.showPwdForm   = false;
    this.showAddBooth  = false;
    this.isEditingProfile = false;
    this.cdr.markForCheck();

    this.http.get<any>(`${this.apiBase}/owners/${owner.id}`, { headers: this.headers })
      .subscribe({
        next: res => {
          this.selectedOwner = res;
          this.detailLoading = false;
          this.cdr.markForCheck();
        },
        error: () => {
          this.detailLoading = false;
          this.cdr.markForCheck();
        },
      });
  }

  closeDetail() {
    this.selectedOwner = null;
    this.isEditingProfile = false;
    this.cdr.markForCheck();
  }

  selectTab(tab: string) {
    this.detailTab = tab;
    if (tab === 'performance' && !this.ownerStats) {
      this.loadStats();
    }
    this.cdr.markForCheck();
  }

  loadStats() {
    const id = this.selectedOwner.owner.id;
    this.http.get<any>(`${this.apiBase}/owners/${id}/stats`, { headers: this.headers })
      .subscribe({
        next: res => {
          this.ownerStats = res;
          this.cdr.markForCheck();
        },
      });
  }

  toggleBan() {
    const id = this.selectedOwner.owner.id;
    this.http.patch(`${this.apiBase}/owners/${id}/toggle-ban`, {}, { headers: this.headers })
      .subscribe({
        next: (res: any) => {
          this.selectedOwner.login.banned = res.banned;
          const idx = this.owners.findIndex(o => o.id === id);
          if (idx >= 0) this.owners[idx].banned = res.banned;
          this.cdr.markForCheck();
        },
      });
  }

  submitPassword() {
    if (!this.newPassword || this.newPassword.length < 6) return;
    this.pwdSaving = true;
    const id = this.selectedOwner.owner.id;
    this.http.patch(`${this.apiBase}/owners/${id}/reset-password`,
      { newPassword: this.newPassword }, { headers: this.headers })
      .subscribe({
        next: () => {
          this.pwdSaving   = false;
          this.pwdMsg      = this.t('saved');
          this.newPassword = '';
          this.cdr.markForCheck();
          setTimeout(() => {
            this.pwdMsg = '';
            this.showPwdForm = false;
            this.cdr.markForCheck();
          }, 2000);
        },
        error: () => {
          this.pwdSaving = false;
          this.cdr.markForCheck();
        },
      });
  }

  async impersonateOwner(owner: any) {
    try {
      await this.auth.impersonate(owner.id);
      this.router.navigate(['/dashboard/home']);
    } catch (err: any) {
      this.errorMsg = err.message || this.t('error');
      this.cdr.markForCheck();
    }
  }

  submitAddBooth() {
    if (!this.newBoothId) return;
    this.boothSaving = true;
    const id = this.selectedOwner.owner.id;
    this.http.post(`${this.apiBase}/owners/${id}/booths`,
      { idBooth: this.newBoothId }, { headers: this.headers })
      .subscribe({
        next: () => {
          this.boothSaving  = false;
          this.newBoothId   = '';
          this.showAddBooth = false;
          this.openOwner(this.selectedOwner.owner);
        },
        error: () => {
          this.boothSaving = false;
          this.cdr.markForCheck();
        },
      });
  }

  unassignBooth(idBooth: number) {
    const id = this.selectedOwner.owner.id;
    this.http.delete(`${this.apiBase}/owners/${id}/booths/${idBooth}`, { headers: this.headers })
      .subscribe({
        next: () => this.openOwner(this.selectedOwner.owner),
      });
  }

  isOnline(lastConn: string | null): boolean {
    if (!lastConn) return false;
    return (Date.now() - new Date(lastConn).getTime()) < 10 * 60 * 1000;
  }

  get maxBar(): number {
    if (!this.ownerStats?.monthly?.length) return 1;
    return Math.max(...this.ownerStats.monthly.map((m: any) => m.count));
  }
}