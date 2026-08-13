import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LaneWorkspaceStore } from '../core/lane-workspace.store';
import { SessionStore } from '../core/session.store';
import { ToastService } from '../core/toast.service';

/**
 * Workspace layout: topbar (brand, global search, profile) + sidebar
 * navigation + routed page content. Replaces the `workspace-shell` markup
 * that used to be duplicated inline inside the single monolithic component;
 * now a real Angular layout route wrapping the five workspace pages.
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './shell.component.html',
  styleUrls: ['./shell.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  protected readonly toastService = inject(ToastService);
  protected readonly workspace = inject(LaneWorkspaceStore);

  readonly laneManagementExpanded = this.workspace.laneManagementExpanded;

  toggleLaneManagement(): void {
    this.workspace.toggleLaneManagement();
  }

  setSearchQuery(value: string): void {
    this.workspace.setSearchQuery(value);
  }

  logout(): void {
    this.session.logout();
    this.toastService.show('Portal session closed.', 'info');
    void this.router.navigate(['auth']);
  }
}
