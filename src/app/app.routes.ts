import { Routes } from '@angular/router';
import { LaneBuilderComponent } from './user-list.component';

export const routes: Routes = [
  { path: '', pathMatch: 'full', redirectTo: 'auth' },
  { path: 'auth', component: LaneBuilderComponent, data: { section: 'auth' } },
  { path: 'dashboard', pathMatch: 'full', redirectTo: 'analysis' },
  { path: 'dashboards', pathMatch: 'full', redirectTo: 'analysis' },
  { path: 'overview', pathMatch: 'full', redirectTo: 'analysis' },
  { path: 'overview-of-lanes', pathMatch: 'full', redirectTo: 'all-lanes' },
  { path: 'lanes-overview', pathMatch: 'full', redirectTo: 'lane-overview' },
  { path: 'reports', pathMatch: 'full', redirectTo: 'analysis' },
  { path: 'lane-builder', component: LaneBuilderComponent, data: { section: 'lane-builder' } },
  { path: 'lane-editor', component: LaneBuilderComponent, data: { section: 'lane-editor' } },
  { path: 'all-lanes', component: LaneBuilderComponent, data: { section: 'all-lanes' } },
  { path: 'analysis', component: LaneBuilderComponent, data: { section: 'analysis' } },
  { path: 'lane-overview', component: LaneBuilderComponent, data: { section: 'lane-overview' } },
  { path: '**', redirectTo: 'auth' },
];