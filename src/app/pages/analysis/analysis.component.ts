import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
  buildAreaPath,
  buildChartPath,
  buildFixedScaleAreaPath,
  buildFixedScalePath,
  createReportDraft,
  todayIso,
} from '../../core/lane-format.util';
import { LaneWorkspaceStore } from '../../core/lane-workspace.store';
import {
  AnalysisAlert,
  AnalysisRange,
  BarChartEntry,
  ComparisonBar,
  LaneVariant,
  LaneVariantId,
  LanePerformanceRow,
  MetricCard,
  ReportDraft,
  ReportRow,
  ReportViewMode,
  RiskTone,
  ScatterPoint,
  StatusBreakdownItem,
} from '../../core/models';
import { ToastService } from '../../core/toast.service';

@Component({
  selector: 'app-analysis-page',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './analysis.component.html',
  styleUrls: ['./analysis.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class AnalysisPageComponent {
  private readonly router = inject(Router);
  private readonly toast = inject(ToastService);
  protected readonly store = inject(LaneWorkspaceStore);

  readonly reportStatusOptions = ['Draft', 'Under Review', 'Action Required', 'Mitigated'] as const;
  readonly varianceOptions = ['Low', 'Medium', 'High', 'Critical'] as const;

  readonly analysisRange = signal<AnalysisRange>('30d');
  readonly analysisLaneFilter = signal<LaneVariantId | 'all'>('all');
  readonly reportViewMode = signal<ReportViewMode>('updated');
  readonly reportFormOpen = signal(false);
  readonly editingReportId = signal<number | null>(null);
  reportDraft: ReportDraft = createReportDraft();

  readonly analysisActiveLane = computed<LaneVariant | null>(() => {
    const filter = this.analysisLaneFilter();
    if (filter === 'all') return null;
    return this.store.laneVariants().find((l) => l.id === filter) ?? null;
  });

  readonly activeLaneRiskProfile = computed(() => {
    const lane = this.analysisActiveLane() ?? this.store.activeLane();
    return this.store.laneRiskProfiles().get(lane.id) ?? null;
  });

  readonly laneHealthScore = computed<number>(() => {
    const lane = this.analysisActiveLane() ?? this.store.activeLane();
    return this.store.laneRiskProfiles().get(lane.id)?.healthScore ?? 80;
  });

  readonly filteredReportRows = computed(() => {
    const query = this.store.searchQuery().trim().toLowerCase();
    let rows = this.store.reportRows();
    if (query) {
      rows = rows.filter((row) => [row.name, row.owner, row.status, row.variance, row.updatedLabel].join(' ').toLowerCase().includes(query));
    }
    switch (this.reportViewMode()) {
      case 'updated': return [...rows].sort((l, r) => r.updatedOn.localeCompare(l.updatedOn));
      case 'status': return [...rows].sort((l, r) => l.status.localeCompare(r.status));
      case 'owner': return [...rows].sort((l, r) => l.owner.localeCompare(r.owner));
      default: return rows;
    }
  });

  readonly analysisKpis = computed<MetricCard[]>(() => {
    const reports = this.store.reportRows();
    const stops = this.store.activeLaneStops();
    const lanes = this.store.laneVariants();
    const profile = this.activeLaneRiskProfile();

    const criticalCount = reports.filter((r) => r.varianceTone === 'negative').length;
    const warningCount = reports.filter((r) => r.varianceTone === 'warning').length;
    const mitigatedCount = reports.filter((r) => r.status === 'Mitigated').length;
    const riskScore = profile ? profile.healthScore : Math.max(0, 100 - criticalCount * 18 - warningCount * 6);

    const validCerts = stops.filter((s) => !s.complianceStatus.toLowerCase().includes('expired') && !s.complianceStatus.toLowerCase().includes('pending')).length;
    const complianceRate = stops.length ? Math.round((validCerts / stops.length) * 100) : 100;
    const onTimeRate = Math.max(72, 98 - criticalCount * 8 - warningCount * 3);
    const activeRisks = reports.length - mitigatedCount;
    const rangeLabel = this.analysisRange() === '30d' ? 'Last 30 days' : this.analysisRange() === '90d' ? 'Last 90 days' : 'Last 12 months';

    return [
      { label: 'Route Health', value: `${riskScore}/100`, detail: profile ? `${profile.riskClass} · Risk ${profile.riskScore.toFixed(1)}/10` : criticalCount ? `${criticalCount} critical event${criticalCount > 1 ? 's' : ''}` : 'No critical events', tone: riskScore >= 75 ? 'positive' : riskScore >= 60 ? 'warning' : 'negative' },
      { label: 'Active Risks', value: `${activeRisks}`, detail: `${mitigatedCount} mitigated · ${reports.length} total`, tone: criticalCount > 0 ? 'negative' : warningCount > 0 ? 'warning' : 'positive' },
      { label: 'Audit Compliance', value: `${complianceRate}%`, detail: `${validCerts} of ${stops.length} checkpoints certified`, tone: complianceRate >= 90 ? 'positive' : complianceRate >= 75 ? 'warning' : 'negative' },
      { label: 'On-Time Rate', value: `${onTimeRate}%`, detail: rangeLabel, tone: onTimeRate >= 90 ? 'positive' : onTimeRate >= 80 ? 'warning' : 'negative' },
      { label: 'Active Lanes', value: `${lanes.length}`, detail: `${this.store.customLaneCount()} custom · ${lanes.length - this.store.customLaneCount()} system`, tone: 'positive' },
    ];
  });

  readonly lanePerformanceRows = computed<LanePerformanceRow[]>(() =>
    this.store.laneVariants().map((lane) => ({
      laneId: lane.id, label: lane.label, title: lane.title, score: lane.score, duration: lane.duration, stops: lane.stops.length,
      riskLevel: lane.tone === 'positive' ? 'Low' : lane.tone === 'warning' ? 'Moderate' : 'High', tone: lane.tone,
      onTimeRate: this.store.getOnTimeForRoute(lane.id),
    })),
  );

  readonly healthChartBars = computed<BarChartEntry[]>(() => {
    const profiles = this.store.laneRiskProfiles();
    return this.store.laneVariants().map((lane) => {
      const profile = profiles.get(lane.id);
      const health = profile?.healthScore ?? (parseFloat(lane.score) || 90);
      const tone: RiskTone = health >= 75 ? 'positive' : health >= 60 ? 'warning' : 'negative';
      return { label: lane.label, value: health, maxValue: 100, tone, detail: `${health}/100 · ${profile?.riskClass ?? ''}` };
    });
  });

  readonly statusBreakdownItems = computed<StatusBreakdownItem[]>(() => {
    const reports = this.store.reportRows();
    if (!reports.length) return [{ label: 'No events recorded', count: 0, percentage: 100, tone: 'neutral' }];
    const groups: Array<{ label: string; status: string; tone: RiskTone }> = [
      { label: 'Mitigated', status: 'Mitigated', tone: 'positive' },
      { label: 'Under Review', status: 'Under Review', tone: 'warning' },
      { label: 'Action Required', status: 'Action Required', tone: 'negative' },
      { label: 'Draft', status: 'Draft', tone: 'neutral' },
    ];
    return groups
      .map((group) => ({ label: group.label, count: reports.filter((r) => r.status === group.status).length, percentage: Math.round((reports.filter((r) => r.status === group.status).length / reports.length) * 100), tone: group.tone }))
      .filter((item) => item.count > 0);
  });

  readonly analysisAlerts = computed<AnalysisAlert[]>(() => {
    const laneAlerts = this.store.activeLaneStops().filter((stop) => stop.riskTone !== 'positive').map((stop): AnalysisAlert => ({
      title: `${stop.name} requires attention`, detail: stop.alertNote ?? `${stop.complianceStatus} | ${stop.leadTime}`, priority: stop.riskTone === 'negative' ? 'high' : 'medium',
    }));
    if (laneAlerts.length) return laneAlerts;
    return [{ title: 'No active lane alerts', detail: 'All route checkpoints are currently operating inside target thresholds.', priority: 'low' }];
  });

  readonly analysisChartLabels = computed(() => {
    if (this.analysisRange() === '30d') return ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    if (this.analysisRange() === '90d') return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  });
  readonly analysisChartPath = computed(() => {
    if (this.analysisRange() === '30d') return buildChartPath([16, 17, 28, 27]);
    if (this.analysisRange() === '90d') return buildChartPath([12, 20, 18, 31, 16, 27]);
    return buildChartPath([22, 18, 24, 19, 28, 21, 31, 27, 23, 18, 15, 20]);
  });
  readonly analysisChartAreaPath = computed(() => {
    if (this.analysisRange() === '30d') return buildAreaPath([16, 17, 28, 27]);
    if (this.analysisRange() === '90d') return buildAreaPath([12, 20, 18, 31, 16, 27]);
    return buildAreaPath([22, 18, 24, 19, 28, 21, 31, 27, 23, 18, 15, 20]);
  });

  readonly scoreVsRiskPoints = computed<ScatterPoint[]>(() => {
    const profiles = this.store.laneRiskProfiles();
    return this.store.laneVariants().map((lane) => {
      const profile = profiles.get(lane.id);
      const score = Math.min(100, Math.max(60, parseFloat(lane.score) || 90));
      const risk = profile?.riskScore ?? this.store.getLaneRiskScoreNum(lane);
      return { id: lane.id, label: lane.label, scoreNum: score, riskNum: risk, tone: profile?.tone ?? lane.tone, xPct: Math.min(92, Math.max(5, ((score - 60) / 40) * 100)), yPct: Math.min(92, Math.max(5, ((risk - 1) / 9) * 100)) };
    });
  });

  readonly primaryVsBackupData = computed<ComparisonBar[]>(() => {
    const group = this.store.activeGroup();
    if (!group || !group.alternatives.length) return [];
    const primary = group.primary;
    const backup = group.alternatives[0];
    const primaryRisk = this.store.getLaneRiskScoreNum(primary);
    const backupRisk = this.store.getLaneRiskScoreNum(backup);
    const primaryOnTime = parseFloat(this.store.getOnTimeForRoute(primary.id)) || 94;
    const backupOnTime = parseFloat(this.store.getOnTimeForRoute(backup.id)) || 94;
    const parseDur = (d: string) => parseFloat(d) || 36;
    const primaryDur = parseDur(primary.duration);
    const backupDur = parseDur(backup.duration);
    const safeMax = (a: number, b: number) => Math.max(a, b, 0.1);
    return [
      { metric: 'Risk Score', primaryValue: primaryRisk, backupValue: backupRisk, primaryLabel: primary.label, backupLabel: backup.label, unit: '/10', lowerIsBetter: true, primaryPct: (primaryRisk / 10) * 100, backupPct: (backupRisk / 10) * 100 },
      { metric: 'On-Time Rate', primaryValue: primaryOnTime, backupValue: backupOnTime, primaryLabel: primary.label, backupLabel: backup.label, unit: '%', lowerIsBetter: false, primaryPct: primaryOnTime, backupPct: backupOnTime },
      { metric: 'Lead Time', primaryValue: primaryDur, backupValue: backupDur, primaryLabel: primary.label, backupLabel: backup.label, unit: 'h', lowerIsBetter: true, primaryPct: (primaryDur / safeMax(primaryDur, backupDur)) * 100, backupPct: (backupDur / safeMax(primaryDur, backupDur)) * 100 },
    ];
  });

  readonly riskTrendValues = computed<number[]>(() => {
    const lane = this.analysisActiveLane();
    const base = lane ? this.store.getLaneRiskScoreNum(lane) : 5.2;
    if (this.analysisRange() === '30d') return [Math.max(1, base - 1.8), Math.max(1, base - 0.9), Math.min(10, base + 1.1), base];
    if (this.analysisRange() === '90d') return [Math.max(1, base - 2.2), Math.max(1, base - 0.4), Math.min(10, base + 0.7), Math.min(10, base + 2.1), base, Math.max(1, base - 0.5)];
    return [5.2, 4.3, 5.7, 4.5, Math.min(10, base + 1.5), 5.0, Math.min(10, base + 2.2), Math.min(10, base + 1.2), 5.5, 4.3, Math.max(1, base - 1.2), 4.8];
  });
  readonly riskChartPath = computed(() => buildFixedScalePath(this.riskTrendValues(), 1, 10));
  readonly riskAreaChartPath = computed(() => buildFixedScaleAreaPath(this.riskTrendValues(), 1, 10));

  setAnalysisRange(range: AnalysisRange): void { this.analysisRange.set(range); }
  isAnalysisRange(range: AnalysisRange): boolean { return this.analysisRange() === range; }
  setAnalysisLaneFilter(laneId: LaneVariantId | 'all'): void { this.analysisLaneFilter.set(laneId); }
  applyReportViewMode(mode: ReportViewMode): void { this.reportViewMode.set(mode); }
  getBarWidth(bar: BarChartEntry): number { return Math.min(100, Math.round((bar.value / bar.maxValue) * 100)); }
  absVal(n: number): number { return Math.abs(n); }

  getLaneHealthLabel(): string {
    const score = this.laneHealthScore();
    if (score >= 90) return 'Excellent';
    if (score >= 75) return 'Good';
    if (score >= 60) return 'Warning';
    return 'Critical';
  }
  getLaneHealthTone(): RiskTone {
    const score = this.laneHealthScore();
    if (score >= 75) return 'positive';
    if (score >= 60) return 'warning';
    return 'negative';
  }
  getWhyRecommended(lane: LaneVariant): string {
    const primaryLane = this.store.activeGroup()?.primary;
    if (!primaryLane || lane.id === primaryLane.id) return '';
    const primaryRisk = this.store.getLaneRiskScoreNum(primaryLane);
    const thisRisk = this.store.getLaneRiskScoreNum(lane);
    const reasons: string[] = [];
    if (thisRisk < primaryRisk) reasons.push(`lower risk score (${thisRisk.toFixed(1)} vs ${primaryRisk.toFixed(1)})`);
    const primaryOnTime = parseFloat(this.store.getOnTimeForRoute(primaryLane.id)) || 94;
    const thisOnTime = parseFloat(this.store.getOnTimeForRoute(lane.id)) || 94;
    if (thisOnTime > primaryOnTime) reasons.push(`higher on-time rate (${thisOnTime}% vs ${primaryOnTime}%)`);
    return reasons.length ? `Recommended: ${reasons.join(' and ')}.` : 'Stable route with no active disruptions.';
  }

  navigateToAllLanes(): void {
    void this.router.navigate(['all-lanes']);
  }

  exportAnalysis(): void {
    const kpis = this.analysisKpis().map((m) => `${m.label}: ${m.value} (${m.detail})`).join('\n');
    const lanes = this.lanePerformanceRows().map((row) => `${row.label}: ${row.title} | Score: ${row.score} | Duration: ${row.duration} | Risk: ${row.riskLevel} | On-Time: ${row.onTimeRate}`).join('\n');
    const risks = this.filteredReportRows().map((row) => `${row.name} | ${row.owner} | ${row.variance} | ${row.status} | ${row.updatedLabel}`).join('\n');
    this.download(
      `lane-analysis-${todayIso()}.txt`,
      `4VISO Analysis Export\nGenerated: ${new Date().toLocaleString()}\nPeriod: ${this.analysisRange()}\n\nKey Performance Indicators\n${kpis}\n\nLane Performance\n${lanes}\n\nRisk Events\n${risks}\n`,
    );
    this.toast.show('Analysis exported.', 'success');
  }

  private download(fileName: string, content: string): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return;
    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(blobUrl);
  }

  beginAddReport(): void {
    this.editingReportId.set(null);
    this.reportDraft = createReportDraft();
    this.reportFormOpen.set(true);
  }
  editReport(row: ReportRow): void {
    this.editingReportId.set(row.id);
    this.reportDraft = createReportDraft(row);
    this.reportFormOpen.set(true);
  }
  cancelReportForm(): void {
    this.reportFormOpen.set(false);
    this.editingReportId.set(null);
  }
  saveReport(): void {
    const ok = this.store.saveReport(this.reportDraft, this.editingReportId());
    if (ok) {
      this.reportFormOpen.set(false);
      this.editingReportId.set(null);
      this.reportDraft = createReportDraft();
    }
  }
  deleteReport(id: number): void {
    this.store.deleteReport(id);
    if (this.editingReportId() === id) this.cancelReportForm();
  }
}
