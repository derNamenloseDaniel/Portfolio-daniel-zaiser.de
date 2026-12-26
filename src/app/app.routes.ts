import { Routes } from '@angular/router';

export const routes: Routes = [
  {
    path: '',
    title: 'title.home',
    loadComponent: () => import('./pages/home/home').then((m) => m.Home),
  },
  {
    path: 'projects',
    title: 'nav.projects',
    loadComponent: () => import('./pages/projects/projects').then((m) => m.Projects),
  },
  {
    path: 'projects/learnable-maps',
    title: 'maps.title',
    loadComponent: () => import('./pages/learnable-maps/learnable-maps').then((m) => m.LearnableMaps),
  },
  {
    path: 'for-recruiters',
    title: 'nav.recruiters',
    loadComponent: () => import('./pages/recruiters/recruiters').then((m) => m.Recruiters),
  },
  {
    path: 'archive',
    title: 'archive.title',
    loadComponent: () => import('./pages/archive/archive').then((m) => m.Archive),
  },
  {
    // Hidden route — intentionally not linked in the UI, shared by URL only.
    path: 'arcade',
    title: 'title.arcade',
    loadComponent: () => import('./pages/arcade/arcade').then((m) => m.Arcade),
  },
  {
    path: 'impressum',
    title: 'footer.imprint',
    loadComponent: () => import('./pages/impressum/impressum').then((m) => m.Impressum),
  },
  {
    path: '**',
    title: 'notfound.title',
    loadComponent: () => import('./pages/not-found/not-found').then((m) => m.NotFound),
  },
];
