import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { getAlternativeRoleLabel } from '../../core/lane-format.util';
import { LaneWorkspaceStore } from '../../core/lane-workspace.store';
import { LaneGroupId, LaneVariantId } from '../../core/models';

@Component({
  selector: 'app-all-lanes-page',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './all-lanes.component.html',
  styleUrls: ['./all-lanes.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AllLanesPageComponent {
  private readonly router = inject(Router);
  protected readonly store = inject(LaneWorkspaceStore);

  readonly getAlternativeRoleLabel = getAlternativeRoleLabel;

  goToLaneBuilder(): void {
    void this.router.navigate(['lane-builder']);
  }

  openLaneGroup(groupId: LaneGroupId): void {
    const primaryId = this.store.primaryLaneIdForGroup(groupId);
    if (primaryId) {
      this.store.setActiveLane(primaryId);
      void this.router.navigate(['lane-overview']);
    }
  }

  openLaneOverview(laneId: LaneVariantId): void {
    this.store.setActiveLane(laneId);
    void this.router.navigate(['lane-overview']);
  }

  deleteCustomLane(laneId: LaneVariantId): void {
    this.store.deleteCustomLane(laneId);
  }
}
