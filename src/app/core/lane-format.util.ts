// Small, dependency-free formatting/inference helpers shared by the
// workspace store and the page components. Kept as plain functions (not a
// service) since none of them need injection or hold state.

import { LaneDraft, LaneStop, LaneStopDraft, PlanItem, ReportDraft, ReportRow, RiskTone, ScheduleEvent } from './models';

/**
 * Maps builder slots (origin, checkpoint index, destination) to the
 * backend lane_stops.sequence they'd get if sent through "Evaluate
 * Compliance" right now — a slot with no company assigned is skipped
 * entirely on the backend, so it maps to null here too. Shared by
 * lane-builder.component.ts (to look up which cells belong to which
 * slot while building) and lane-workspace.store.ts's createLane() (to
 * stamp the same sequence numbers onto the persisted LaneVariant's
 * stops) so the two can never compute this differently and silently
 * point at the wrong backend stop.
 */
export function computeComplianceStopSequences(
  originCompanyId: number | null,
  checkpointCompanyIds: readonly (number | null)[],
  destCompanyId: number | null,
): { origin: number | null; checkpoints: (number | null)[]; destination: number | null } {
  let seq = 0;
  const origin = originCompanyId !== null ? ++seq : null;
  const checkpoints = checkpointCompanyIds.map((companyId) => (companyId !== null ? ++seq : null));
  const destination = destCompanyId !== null ? seq + 1 : null;
  return { origin, checkpoints, destination };
}

export function inferRiskTone(riskTag: string): RiskTone {
  const normalized = riskTag.trim().toLowerCase();
  if (normalized.includes('critical') || normalized.includes('high') || normalized.includes('block')) return 'negative';
  if (normalized.includes('moderate') || normalized.includes('monitor') || normalized.includes('watch') || normalized.includes('delay')) return 'warning';
  if (normalized.includes('ready') || normalized.includes('stable') || normalized.includes('low')) return 'positive';
  return 'neutral';
}

export function inferVarianceTone(variance: string): RiskTone {
  const normalized = variance.trim().toLowerCase();
  if (normalized.includes('critical') || normalized.includes('high')) return 'negative';
  if (normalized.includes('medium') || normalized.includes('moderate') || normalized.startsWith('-')) return 'warning';
  if (normalized.includes('low') || normalized.includes('mitigated') || normalized.startsWith('+')) return 'positive';
  return 'neutral';
}

export function todayIso(): string {
  return new Date().toISOString().slice(0, 10);
}

export function formatDateLabel(rawValue: string): string {
  const value = new Date(rawValue);
  if (Number.isNaN(value.getTime())) return rawValue;
  return value.toLocaleDateString('en-US', { month: 'short', day: '2-digit', year: 'numeric' });
}

export function formatDateTimeDisplay(date: Date): string {
  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const d = date.getDate().toString().padStart(2, '0');
  const h = date.getHours().toString().padStart(2, '0');
  const m = date.getMinutes().toString().padStart(2, '0');
  return `${d} ${months[date.getMonth()]}, ${h}:${m}`;
}

export function parseDurationHrs(text: string): number | null {
  if (!text) return null;
  const range = text.match(/(\d+\.?\d*)\s*[-–]\s*(\d+\.?\d*)/);
  if (range) return (parseFloat(range[1]) + parseFloat(range[2])) / 2;
  const single = text.match(/(\d+\.?\d*)/);
  return single ? parseFloat(single[1]) : null;
}

export function extractPlanItemValue(detail: string, fieldNames: readonly string[]): string | null {
  for (const fieldName of fieldNames) {
    const matcher = new RegExp(`${fieldName}:\\s*(.*?)(?=\\s{2,}[A-Za-z][A-Za-z ()/+.-]*:|$)`, 'i');
    const match = detail.match(matcher);
    if (match?.[1]?.trim()) return match[1].trim();
  }
  return null;
}

export function getPlanItemCompany(item: PlanItem): string {
  return extractPlanItemValue(item.detail, ['Company', 'Operator']) ?? '4VISO Partner Network';
}

export function getPlanItemMode(item: PlanItem): string {
  return extractPlanItemValue(item.detail, ['Mode']) ?? 'Standard handling';
}

export function getPlanItemCertification(item: PlanItem): string {
  return extractPlanItemValue(item.detail, ['Certification']) ?? extractPlanItemValue(item.detail, ['Time']) ?? 'Validated handling';
}

export function getAlternativeRoleLabel(index: number): string {
  if (index === 0) return 'Backup Route';
  if (index === 1) return 'Emergency Route';
  return `Alt ${index + 1}`;
}

export function getTransportModeIconType(mode: string): string {
  const normalized = (mode ?? '').toLowerCase();
  if (normalized.includes('air') || normalized.includes('charter')) return 'airplane';
  if (normalized.includes('ground') || normalized.includes('reefer')) return 'truck';
  if (normalized.includes('final mile') || normalized.includes('van') || normalized.includes('courier')) return 'courier';
  if (normalized.includes('rail') || normalized.includes('train')) return 'train';
  if (normalized.includes('sea') || normalized.includes('ship')) return 'ship';
  return 'truck';
}

export function getTransportModeLabel(mode: string): string {
  const normalized = (mode ?? '').toLowerCase();
  if (normalized.includes('air hub')) return 'Air Freight';
  if (normalized.includes('charter')) return 'Air Charter';
  if (normalized.includes('ground') || normalized.includes('reefer')) return 'Road / Reefer Truck';
  if (normalized.includes('final mile') || normalized.includes('van')) return 'Last-Mile Delivery';
  if (normalized.includes('transit hub')) return 'Air Freight';
  if (normalized.includes('rail') || normalized.includes('train')) return 'Rail Freight';
  if (normalized.includes('sea') || normalized.includes('ship')) return 'Sea Freight';
  if (normalized.includes('warehouse')) return 'Warehouse Transfer';
  return mode || 'Transport';
}

export function buildPlanItemsFromDraft(draft: LaneStopDraft): PlanItem[] {
  const lines = draft.planNotes.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  if (!lines.length) {
    return [{ label: 'Manual follow-up', detail: draft.summary.trim() || 'Action items to be defined.', status: 'Open', tone: inferRiskTone(draft.riskTag) }];
  }

  return lines.map((line) => {
    const [rawLabel, ...rawDetailParts] = line.split(':');
    const label = rawLabel.trim() || 'Action';
    const detail = rawDetailParts.join(':').trim() || draft.summary.trim() || 'Review details required.';
    return { label, detail, status: inferRiskTone(draft.riskTag) === 'positive' ? 'Low' : 'Moderate', tone: inferRiskTone(draft.riskTag) };
  });
}

export function createLaneStopDraft(stop?: LaneStop, defaultTemperature = '2C - 8C (Cold Chain)'): LaneStopDraft {
  return {
    code: stop?.code ?? '',
    name: stop?.name ?? '',
    location: stop?.location ?? '',
    type: stop?.type ?? '',
    temperature: stop?.temperature ?? defaultTemperature,
    complianceStatus: stop?.complianceStatus ?? '',
    riskTag: stop?.riskTag ?? 'Risk Moderate',
    leadTime: stop?.leadTime ?? '',
    laneLabel: stop?.laneLabel ?? '',
    facility: stop?.facility ?? '',
    reliability: stop?.reliability ?? '',
    summary: stop?.summary ?? '',
    planNotes: stop?.planItems.map((item) => `${item.label}: ${item.detail}`).join('\n') ?? 'Plan A - Standard handling: Operator: TBD   Mode: Transit Hub',
  };
}

export function createReportDraft(row?: ReportRow): ReportDraft {
  return {
    name: row?.name ?? '',
    owner: row?.owner ?? '',
    status: row?.status ?? 'Draft',
    variance: row?.variance ?? 'Low',
    updatedOn: row?.updatedOn ?? todayIso(),
  };
}

export function createLaneDraft(defaultTemperature = '2C - 8C (Cold Chain)'): LaneDraft {
  return {
    label: '', viaCode: '', viaName: '', viaLocation: '',
    transportMode: 'Air Hub',
    checkpointTemperature: defaultTemperature,
    checkpointCertification: '', facility: '', duration: '', score: '', summary: '',
    riskTag: 'Risk Low', shipmentId: '', priority: 'Normal', laneStatus: 'Active',
  };
}

export function buildChartPath(values: number[]): string {
  const width = 100, height = 42;
  const max = Math.max(...values), min = Math.min(...values);
  const range = Math.max(max - min, 1);
  const step = width / Math.max(values.length - 1, 1);
  return values.map((value, index) => {
    const x = Number((index * step).toFixed(2));
    const y = Number((height - ((value - min) / range) * height).toFixed(2));
    return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');
}

export function buildAreaPath(values: number[]): string {
  const width = 100, height = 42;
  const max = Math.max(...values), min = Math.min(...values);
  const range = Math.max(max - min, 1);
  const step = width / Math.max(values.length - 1, 1);
  const points = values.map((value, index) => {
    const x = Number((index * step).toFixed(2));
    const y = Number((height - ((value - min) / range) * height).toFixed(2));
    return `${x} ${y}`;
  });
  return `M 0 ${height} L ${points.join(' L ')} L ${width} ${height} Z`;
}

export function buildFixedScalePath(values: number[], minScale: number, maxScale: number): string {
  const width = 100, height = 42;
  const range = maxScale - minScale;
  const step = width / Math.max(values.length - 1, 1);
  return values.map((value, index) => {
    const x = Number((index * step).toFixed(2));
    const clamped = Math.max(minScale, Math.min(maxScale, value));
    const y = Number((height - ((clamped - minScale) / range) * (height - 4) - 2).toFixed(2));
    return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
  }).join(' ');
}

export function buildFixedScaleAreaPath(values: number[], minScale: number, maxScale: number): string {
  const width = 100, height = 42;
  const range = maxScale - minScale;
  const step = width / Math.max(values.length - 1, 1);
  const points = values.map((value, index) => {
    const x = Number((index * step).toFixed(2));
    const clamped = Math.max(minScale, Math.min(maxScale, value));
    const y = Number((height - ((clamped - minScale) / range) * (height - 4) - 2).toFixed(2));
    return `${x} ${y}`;
  });
  return `M 0 ${height} L ${points.join(' L ')} L ${width} ${height} Z`;
}

export function buildScheduleEntries(stops: LaneStop[]): ScheduleEvent[] {
  const base = new Date();
  base.setHours(8, 30, 0, 0);
  return stops.map((stop, index) => {
    const eventTime = new Date(base);
    eventTime.setHours(base.getHours() + index * 7);
    return {
      name: stop.name,
      detail: `${stop.location} • ${stop.laneLabel}`,
      status: index === stops.length - 1 ? 'Estimated' : index === 0 ? 'Processed' : 'In Transit',
      tone: index === stops.length - 1 ? 'neutral' : stop.riskTone,
      timestamp: eventTime.toLocaleString('en-US', { month: 'short', day: '2-digit', hour: '2-digit', minute: '2-digit', hour12: false }),
    };
  });
}

export function downloadFile(fileName: string, content: string, mimeType: string): void {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) return;
  const blob = new Blob([content], { type: mimeType });
  const blobUrl = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = blobUrl;
  link.download = fileName;
  link.click();
  URL.revokeObjectURL(blobUrl);
}
