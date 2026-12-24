import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { AuthStore } from './core/state/auth.store';
import { Shell } from './features/shell';
import { Welcome } from './features/welcome';

const signedIn: CanActivateFn = (_route, state) =>
  inject(AuthStore).isSignedIn() || inject(Router).createUrlTree(['/login'], { queryParams: { redirect: state.url } });

const admin: CanActivateFn = () => inject(AuthStore).isAdmin() || inject(Router).createUrlTree(['/home']);

const signedOut: CanActivateFn = () => !inject(AuthStore).isSignedIn() || inject(Router).createUrlTree(['/home']);

/** Search-engine text per page. Personal pages are never indexed. */
const PRIVATE = { seo: { noindex: true } };

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'home' },
  { path: 'welcome', component: Welcome, title: 'Escape', data: PRIVATE },
  { path: 'login', canActivate: [signedOut], loadComponent: () => import('./features/login').then((m) => m.Login), title: 'Kirish · Escape', data: PRIVATE },
  {
    path: '',
    component: Shell,
    children: [
      {
        path: 'home',
        loadComponent: () => import('./features/home').then((m) => m.Home),
        title: 'Escape — Chimyon, Chorvoq va Zomindagi dachalarni onlayn bron qilish',
        data: { seo: { description: 'Toshkent atrofidagi tekshirilgan dachalar: basseyn, sauna, mangal. Narxlar so‘mda, onlayn to‘lov, har bronda 1–3% keshbek.' } },
      },
      {
        path: 'results',
        loadComponent: () => import('./features/results').then((m) => m.Results),
        title: 'Dachalar ro‘yxati va xaritada · Escape',
        data: { seo: { description: 'Sanalar, mehmonlar soni, narx va qulayliklar bo‘yicha dacha tanlang. Xaritada ko‘ring va onlayn bron qiling.' } },
      },
      { path: 'favorites', canActivate: [signedIn], loadComponent: () => import('./features/favorites').then((m) => m.Favorites), title: 'Sevimlilar · Escape', data: PRIVATE },
      { path: 'bonuses', canActivate: [signedIn], loadComponent: () => import('./features/bonuses').then((m) => m.Bonuses), title: 'Bonuslar · Escape', data: PRIVATE },
      { path: 'bookings', canActivate: [signedIn], loadComponent: () => import('./features/bookings').then((m) => m.Bookings), title: 'Bronlarim · Escape', data: PRIVATE },
      { path: 'profile', canActivate: [signedIn], loadComponent: () => import('./features/profile').then((m) => m.Profile), title: 'Profil · Escape', data: PRIVATE },
      { path: 'host', canActivate: [signedIn], loadComponent: () => import('./features/host/host-dashboard').then((m) => m.HostDashboard), title: 'Uy egasi · Escape', data: PRIVATE },
      { path: 'host/new', canActivate: [signedIn], loadComponent: () => import('./features/host/listing-form').then((m) => m.ListingForm), title: 'Dacha qo‘shish · Escape', data: PRIVATE },
      { path: 'host/:id/edit', canActivate: [signedIn], loadComponent: () => import('./features/host/listing-form').then((m) => m.ListingForm), title: 'Tahrirlash · Escape', data: PRIVATE },
      { path: 'admin', canActivate: [signedIn, admin], loadComponent: () => import('./features/admin/admin').then((m) => m.Admin), title: 'Boshqaruv · Escape', data: PRIVATE },
      { path: 'host/:id/calendar', canActivate: [signedIn], loadComponent: () => import('./features/host/host-calendar').then((m) => m.HostCalendar), title: 'Kalendar · Escape', data: PRIVATE },
    ],
  },
  {
    path: 'dacha/:id',
    loadComponent: () => import('./features/dacha-detail').then((m) => m.DachaDetail),
    title: 'Dacha · Escape',
  },
  { path: 'legal/:id', loadComponent: () => import('./features/legal').then((m) => m.Legal), title: 'Hujjatlar · Escape' },
  { path: '**', redirectTo: 'home' },
];
