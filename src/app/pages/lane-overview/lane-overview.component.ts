import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { Router } from '@angular/router';
import { getPlanItemCertification, getPlanItemCompany, getPlanItemMode, getTransportModeIconType, getTransportModeLabel } from '../../core/lane-format.util';
import { LaneWorkspaceStore } from '../../core/lane-workspace.store';
import { RiskEngineService } from '../../core/risk-engine.service';
import { LaneStop, LaneVariantId } from '../../core/models';
import { SupplyChainMapComponent } from '../../shared/supply-chain-map/supply-chain-map.component';
import { TransportIconComponent } from '../../shared/transport-icon/transport-icon.component';

@Component({
  selector: 'app-lane-overview-page',
  standalone: true,
  imports: [CommonModule, SupplyChainMapComponent, TransportIconComponent],
  templateUrl: './lane-overview.component.html',
  styleUrls: ['./lane-overview.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaneOverviewPageComponent {
  private readonly router = inject(Router);
  private readonly riskEngine = inject(RiskEngineService);
  protected readonly store = inject(LaneWorkspaceStore);

  readonly getTransportModeIconType = getTransportModeIconType;
  readonly getTransportModeLabel = getTransportModeLabel;
  readonly getPlanItemCompany = getPlanItemCompany;
  readonly getPlanItemMode = getPlanItemMode;
  readonly getPlanItemCertification = getPlanItemCertification;

  goToAllLanes(): void {
    void this.router.navigate(['all-lanes']);
  }
  goToLaneBuilder(): void {
    void this.router.navigate(['lane-builder']);
  }

  selectRouteInGroup(routeId: LaneVariantId): void {
    this.store.setActiveLane(routeId);
  }

  getStopAtIndex(index: number): LaneStop | null {
    return this.store.activeLaneStops()[index] ?? null;
  }

  getTransportCarrierFromStop(stop: LaneStop | null): string {
    if (!stop) return '';
    const planItem = stop.planItems[0];
    if (planItem) {
      const company = getPlanItemCompany(planItem);
      if (company && company !== '4VISO Partner Network') return company;
    }
    return stop.facility;
  }
  getTransportCarrierForConnector(stopIndex: number): string {
    return this.getTransportCarrierFromStop(this.getStopAtIndex(stopIndex));
  }

  getLegReliabilityDisplay(stopIndex: number): string {
    return this.riskEngine.deriveLegReliability(this.getStopAtIndex(stopIndex));
  }
  getLegRiskScore(stopIndex: number): number {
    return this.riskEngine.deriveLegRiskScore(this.getStopAtIndex(stopIndex));
  }
  getLegRiskLabel(stopIndex: number): string {
    const stop = this.getStopAtIndex(stopIndex);
    if (!stop) return 'Low';
    return stop.riskTone === 'negative' ? 'High' : stop.riskTone === 'warning' ? 'Moderate' : 'Low';
  }

  trackById(_index: number, item: { id: number }): number {
    return item.id;
  }
  trackByIndex(index: number): number {
    return index;
  }
}
