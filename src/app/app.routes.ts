import { Routes } from '@angular/router';
import { authGuard, guestGuard } from './core/auth.guard';
import { ShellComponent } from './shell/shell.component';

// Each workspace page is lazy-loaded: now that they're real, separate
// components (not one monolithic component), only the page the visitor
// actually opens needs to be fetched, instead of bundling all five into
// the initial payload.
export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'auth' },
  {
    path: 'auth',
    loadComponent: () => import('./pages/auth/auth.component').then((m) => m.AuthPageComponent),
    canActivate: [guestGuard],
  },
  {
    path: '',
    component: ShellComponent,
    canActivate: [authGuard],
    children: [
      { path: 'lane-builder', loadComponent: () => import('./pages/lane-builder/lane-builder.component').then((m) => m.LaneBuilderPageComponent) },
      { path: 'lane-editor', loadComponent: () => import('./pages/lane-editor/lane-editor.component').then((m) => m.LaneEditorPageComponent) },
      { path: 'all-lanes', loadComponent: () => import('./pages/all-lanes/all-lanes.component').then((m) => m.AllLanesPageComponent) },
      { path: 'analysis', loadComponent: () => import('./pages/analysis/analysis.component').then((m) => m.AnalysisPageComponent) },
      { path: 'lane-overview', loadComponent: () => import('./pages/lane-overview/lane-overview.component').then((m) => m.LaneOverviewPageComponent) },
      // A few reasonable aliases people might type or bookmark.
      { path: 'dashboard', pathMatch: 'full', redirectTo: 'analysis' },
      { path: 'reports', pathMatch: 'full', redirectTo: 'analysis' },
      { path: 'overview', pathMatch: 'full', redirectTo: 'analysis' },
    ],
  },
  { path: '**', redirectTo: 'auth' },
];
