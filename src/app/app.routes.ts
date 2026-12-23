import { inject } from '@angular/core';
import { CanActivateFn, Router, Routes } from '@angular/router';
import { AuthStore } from './core/state/auth.store';
import { Shell } from './features/shell';
import { Welcome } from './features/welcome';

const signedIn: CanActivateFn = (_route, state) =>
  inject(AuthStore).isSignedIn() || inject(Router).createUrlTree(['/login'], { queryParams: { redirect: state.url } });

const admin: CanActivateFn = () => inject(AuthStore).isAdmin() || inject(Router).createUrlTree(['/home']);

const signedOut: CanActivateFn = () => !inject(AuthStore).isSignedIn() || inject(Router).createUrlTree(['/home']);

export const routes: Routes = [
  { path: '', component: Welcome, title: 'Escape' },
  { path: 'login', canActivate: [signedOut], loadComponent: () => import('./features/login').then((m) => m.Login), title: 'Kirish · Escape' },
  {
    path: '',
    component: Shell,
    canActivate: [signedIn],
    children: [
      { path: 'home', loadComponent: () => import('./features/home').then((m) => m.Home), title: 'Asosiy · Escape' },
      { path: 'results', loadComponent: () => import('./features/results').then((m) => m.Results), title: 'Qidiruv · Escape' },
      { path: 'favorites', loadComponent: () => import('./features/favorites').then((m) => m.Favorites), title: 'Sevimlilar · Escape' },
      { path: 'bonuses', loadComponent: () => import('./features/bonuses').then((m) => m.Bonuses), title: 'Bonuslar · Escape' },
      { path: 'bookings', loadComponent: () => import('./features/bookings').then((m) => m.Bookings), title: 'Bronlarim · Escape' },
      { path: 'profile', loadComponent: () => import('./features/profile').then((m) => m.Profile), title: 'Profil · Escape' },
      { path: 'host', loadComponent: () => import('./features/host/host-dashboard').then((m) => m.HostDashboard), title: 'Uy egasi · Escape' },
      { path: 'host/new', loadComponent: () => import('./features/host/listing-form').then((m) => m.ListingForm), title: 'Dacha qo‘shish · Escape' },
      { path: 'host/:id/edit', loadComponent: () => import('./features/host/listing-form').then((m) => m.ListingForm), title: 'Tahrirlash · Escape' },
      { path: 'admin', canActivate: [admin], loadComponent: () => import('./features/admin/admin').then((m) => m.Admin), title: 'Boshqaruv · Escape' },
      { path: 'host/:id/calendar', loadComponent: () => import('./features/host/host-calendar').then((m) => m.HostCalendar), title: 'Kalendar · Escape' },
    ],
  },
  {
    path: 'dacha/:id',
    canActivate: [signedIn],
    loadComponent: () => import('./features/dacha-detail').then((m) => m.DachaDetail),
    title: 'Dacha · Escape',
  },
  { path: 'legal/:id', loadComponent: () => import('./features/legal').then((m) => m.Legal), title: 'Hujjatlar · Escape' },
  { path: '**', redirectTo: '' },
];
