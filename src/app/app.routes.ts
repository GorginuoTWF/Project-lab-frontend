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
      // Compliance risk — a separate backend domain from the lanes above
      // (see core/compliance-risk.service.ts). /compliance-report lists the
      // current user's backend lanes; /compliance-report/:laneId is the
      // per-lane certificate matrix.
      { path: 'compliance-report', loadComponent: () => import('./pages/compliance-report/compliance-report.component').then((m) => m.ComplianceReportPageComponent) },
      { path: 'compliance-report/:laneId', loadComponent: () => import('./pages/compliance-report/compliance-report.component').then((m) => m.ComplianceReportPageComponent) },
      // Round 4, Блок 2: the standalone "what's expiring" screen (Блок 3,
      // round 3) was merged into compliance-report's certificate directory
      // (window filter: all/expired/0-30/31-60/61-90) — same page, same
      // sidebar counter, one fewer route. Kept as a redirect so any
      // bookmark/link to the old URL still lands somewhere real.
      { path: 'expiring', pathMatch: 'full', redirectTo: 'compliance-report' },
      // A few reasonable aliases people might type or bookmark.
      { path: 'dashboard', pathMatch: 'full', redirectTo: 'analysis' },
      { path: 'reports', pathMatch: 'full', redirectTo: 'analysis' },
      { path: 'overview', pathMatch: 'full', redirectTo: 'analysis' },
    ],
  },
  { path: '**', redirectTo: 'auth' },
];
