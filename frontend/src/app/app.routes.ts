// c:\Users\Admin\Desktop\Nueva proj\frontend\src\app\app.routes.ts
import { Routes } from '@angular/router';
import { authGuard } from './guards/auth.guard';
import { ownersResolver } from './pages/owners/owners.resolver';
import { photoboothsResolver } from './pages/photobooths/photobooths.resolver';
import { donglesResolver } from './pages/dongles/dongles.resolver';
import { componentsResolver } from './pages/components/components.resolver';
import { incidentsResolver } from './pages/incidents/incidents.resolver';
import { photosResolver } from './pages/photos/photos.resolver';
import { devAlertsResolver } from './pages/dev-alerts/dev-alerts.resolver';
import { manualsResolver } from './pages/manuals/manuals.resolver';
import { templatesResolver } from './pages/templates/templates.resolver';
import { auditsResolver } from './pages/audits/audits.resolver';
import { fcodeResolver } from './pages/fcode/fcode.resolver';
import { upgradesResolver } from './pages/upgrades/upgrades.resolver';
import { FinishPbComponent } from './pages/finishpb/finishpb.component'
import { productionsResolver } from './pages/productions/productions.resolver';





import { Component } from '@angular/core';
@Component({
  standalone: true,
  template: `
    <div style="display:flex;flex-direction:column;align-items:center;padding:60px;color:#94a3b8">
      <div style="font-size:2.5rem;margin-bottom:12px">🚧</div>
      <p style="font-size:0.95rem">Section under construction</p>
    </div>
  `
})
class PlaceholderComponent {}

export const routes: Routes = [
  // Public landing
  {
    path: '',
    loadComponent: () =>
      import('./pages/welcome/welcome.component').then(m => m.WelcomeComponent),
  },
  // Photo gallery (public)
  {
    path: 'gallery/:code',
    loadComponent: () =>
      import('./pages/gallery/gallery.component').then(m => m.GalleryComponent),
  },
  // Admin panel login
  {
    path: 'login',
    loadComponent: () =>
      import('./pages/login/login.component').then(m => m.LoginComponent),
  },
  // Dashboard (protected) with child routes
  {
    path: 'dashboard',
    canActivate: [authGuard],
    loadComponent: () =>
      import('./pages/dashboard/dashboard.component').then(m => m.DashboardComponent),
    children: [
      { path: '', redirectTo: 'home', pathMatch: 'full' },

      // Built sections
      {
        path: 'home',
        loadComponent: () =>
          import('./pages/home/home.component').then(m => m.HomeDashboardComponent),
      },
      {
        path: 'owners',
        loadComponent: () =>
          import('./pages/owners/owners.component').then(m => m.OwnersComponent),
        resolve: { initial: ownersResolver },
      },
      {
        path: 'photobooths',
        loadComponent: () =>
          import('./pages/photobooths/photobooths.component').then(m => m.PhotoBoothsComponent),
        resolve: { initial: photoboothsResolver },
      },
      {
        path: 'photos',
        loadComponent: () =>
          import('./pages/photos/photos.component').then(m => m.PhotosComponent),
        resolve: { initial: photosResolver },
      },
      {
        path: 'events',
        loadComponent: () =>
          import('./pages/events/events.component').then(m => m.EventsComponent),
      },
      {
        path: 'dongles',
        loadComponent: () =>
          import('./pages/dongles/dongles.component').then(m => m.DonglesComponent),
        resolve: { initial: donglesResolver },
      },
      {
        path: 'emails',
        loadComponent: () =>
          import('./pages/emails/emails.component').then(m => m.EmailsComponent),
      },
      {
        path: 'components',
        loadComponent: () =>
          import('./pages/components/components.component').then(m => m.ComponentsComponent),
        resolve: { initial: componentsResolver },
      },
      {
        path: 'incidents',
        loadComponent: () =>
          import('./pages/incidents/incidents.component').then(m => m.IncidentsComponent),
        resolve: { initial: incidentsResolver },
      },
      {
        path: 'dev-alerts',
        loadComponent: () =>
          import('./pages/dev-alerts/dev-alerts.component').then(m => m.DevAlertsComponent),
        resolve: { initial: devAlertsResolver },
      },
      {
        path: 'manuals',
        loadComponent: () =>
          import('./pages/manuals/manuals.component').then(m => m.ManualsComponent),
        resolve: { initial: manualsResolver },
      },
      
      {
  path: 'templates',
  loadComponent: () => import('./pages/templates/templates.component').then(m => m.TemplatesComponent),
  resolve: { initial: templatesResolver },
},

{
  path: 'audits',
  loadComponent: () =>
    import('./pages/audits/audits.component').then(m => m.AuditsComponent),
  resolve: { initial: auditsResolver },
},

{
  path: 'fcode',
  loadComponent: () =>
    import('./pages/fcode/fcode.component').then(m => m.FcodeComponent),
  resolve: { initial: fcodeResolver },
},

{
  path: 'productions',
  loadComponent: () =>
    import('./pages/productions/productions.component').then(m => m.ProductionsComponent),
  resolve: { initial: productionsResolver },
},

{
  path: 'finishpb',
  component: FinishPbComponent,
},
{
  path: 'upgrades',
  loadComponent: () =>
    import('./pages/upgrades/upgrades.component').then(m => m.UpgradesComponent),
  resolve: { initial: upgradesResolver },
},

      { path: 'alerts',     redirectTo: 'dev-alerts', pathMatch: 'full' },
    ],
  },
  { path: '**', redirectTo: '' },
];