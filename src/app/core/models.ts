// Shared domain types for the 4VISO portal. Extracted from the original
// monolithic LaneBuilderComponent so both the workspace store and the
// individual page components can depend on one canonical set of types.

export type SectionKey = 'auth' | 'lane-builder' | 'lane-editor' | 'analysis' | 'lane-overview' | 'all-lanes';
export type RiskTone = 'positive' | 'warning' | 'negative' | 'neutral';
export type ToastTone = 'success' | 'warning' | 'info';
export type ReportViewMode = 'default' | 'updated' | 'status' | 'owner';
export type AnalysisRange = '30d' | '90d' | '1y';
export type AuthMode = 'create' | 'login';
export type LaneVariantId = string;
export type LaneGroupId = string;
export type MapPointKind = 'start' | 'waypoint' | 'destination';
export type GroupStatus = 'healthy' | 'warning' | 'disrupted';
export type BuilderMode = 'new-group' | 'add-to-group';

export interface MapViewBox { x: number; y: number; w: number; h: number }
export interface MapHub { code: string; city: string; country: string; px: number; py: number; loc: LogisticsLocation }

export interface RouteConfig {
  originLocation: string;
  originSite: string;
  destinationLocation: string;
  destinationSite: string;
  temperature: string;
  serviceLevel: string;
}

export interface PlanItem {
  label: string;
  detail: string;
  status: string;
  tone: RiskTone;
}

export interface LaneStop {
  id: number;
  code: string;
  name: string;
  location: string;
  type: string;
  temperature: string;
  complianceStatus: string;
  riskTag: string;
  riskTone: RiskTone;
  leadTime: string;
  laneLabel: string;
  facility: string;
  summary: string;
  alertNote?: string;
  planItems: PlanItem[];
  // Which backend lane_stops.sequence (see risk-assessment) this stop
  // corresponds to, if the parent LaneVariant has ever been sent through
  // "Evaluate Compliance" in the Lane Builder — null when this exact slot
  // had no company assigned at evaluation time (so the backend has no
  // stop for it), undefined when the lane has never been evaluated at
  // all. See LaneVariant.complianceLaneId and lane-overview.component.ts.
  complianceStopSequence?: number | null;
}

export interface LaneStopDraft {
  code: string;
  name: string;
  location: string;
  type: string;
  temperature: string;
  complianceStatus: string;
  riskTag: string;
  leadTime: string;
  laneLabel: string;
  facility: string;
  summary: string;
  planNotes: string;
}

export interface ReportRow {
  id: number;
  name: string;
  owner: string;
  status: string;
  variance: string;
  varianceTone: RiskTone;
  updatedOn: string;
  updatedLabel: string;
}

export interface ReportDraft {
  name: string;
  owner: string;
  status: string;
  variance: string;
  updatedOn: string;
}

export interface MetricCard {
  label: string;
  value: string;
  detail: string;
  tone: RiskTone;
}

export interface AnalysisAlert {
  title: string;
  detail: string;
  priority: 'high' | 'medium' | 'low';
}

export interface ToastMessage {
  message: string;
  tone: ToastTone;
}

export interface NavItem {
  key: Exclude<SectionKey, 'auth'>;
  label: string;
}

export interface AuthFeature {
  title: string;
  detail: string;
}

export interface PageMeta {
  eyebrow: string;
  title: string;
  subtitle: string;
}

export interface ScheduleEvent {
  name: string;
  detail: string;
  status: string;
  tone: RiskTone;
  timestamp: string;
}

export interface AlternativeRoute {
  laneId: LaneVariantId;
  title: string;
  detail: string;
  duration: string;
  score: string;
  tone: RiskTone;
  actionLabel: string;
}

export interface LaneVariant {
  id: LaneVariantId;
  label: string;
  title: string;
  score: string;
  duration: string;
  tone: RiskTone;
  summary: string;
  stops: LaneStop[];
  isCustom?: boolean;
  groupId?: LaneGroupId;
  priority?: string;
  laneStatus?: string;
  // The backend lanes.id this LaneVariant was last sent to via
  // lane-builder.component.ts's "Evaluate Compliance" — undefined until
  // that's been done at least once. This is the link between the two
  // otherwise-disconnected "lane" domains (see compliance-risk.service.ts's
  // doc comment); lane-overview.component.ts uses it to fetch the real
  // per-stop certification status instead of the decorative
  // stop.complianceStatus string.
  complianceLaneId?: number;
}

export interface LaneMapPoint {
  stopId: number;
  code: string;
  label: string;
  location: string;
  x: number;
  y: number;
  tone: RiskTone;
  kind: MapPointKind;
  isActive: boolean;
}

/** One drawn leg of the route map (Блок 1) — the segment's own SVG path plus enough of its transport-mode metadata to style it and answer "what is this leg" on hover, independent of the single combined-path rendering the map used before. */
export interface MapRouteSegment {
  d: string;
  fromIndex: number;
  toIndex: number;
  mode: string;
  carrier: string;
  leadTime: string;
  implausible: boolean;
  implausibleReason: string | null;
}

export interface GeoCoordinate {
  latitude: number;
  longitude: number;
}

export type GeoJsonPosition = [number, number];
export type GeoJsonLinearRing = GeoJsonPosition[];
export type GeoJsonPolygonCoordinates = GeoJsonLinearRing[];

export interface GeoJsonPolygonGeometry {
  type: 'Polygon';
  coordinates: GeoJsonPolygonCoordinates;
}

export interface GeoJsonMultiPolygonGeometry {
  type: 'MultiPolygon';
  coordinates: GeoJsonPolygonCoordinates[];
}

export type GeoJsonGeometry = GeoJsonPolygonGeometry | GeoJsonMultiPolygonGeometry;

export interface GeoJsonFeatureCollection {
  features?: Array<{
    geometry?: GeoJsonGeometry | null;
  }>;
}

export interface LaneDraft {
  label: string;
  viaCode: string;
  viaName: string;
  viaLocation: string;
  transportMode: string;
  checkpointTemperature: string;
  checkpointCertification: string;
  facility: string;
  duration: string;
  score: string;
  summary: string;
  riskTag: string;
  priority: string;
  laneStatus: string;
}

export type LogisticsRegion = 'Europe' | 'North America' | 'South America' | 'Asia' | 'Middle East' | 'Africa' | 'Oceania';

export interface LogisticsLocation {
  city: string;
  country: string;
  region: LogisticsRegion;
  code: string;
  lat: number;
  lon: number;
  searchTerms: readonly string[];
}

export interface BuilderCheckpoint {
  id: number;
  query: string;
  location: LogisticsLocation | null;
  temperature: string;
  certification: string;
  // Backend company (companies table) linked to this checkpoint — needed
  // so the compliance engine has something to assess. Distinct from
  // `location`, which is purely geographic (for the map) and unrelated to
  // the compliance backend's company catalog. See lane-builder.component.ts.
  //
  // There is no expectedArrival field here on purpose (feature/carrier-
  // compliance, Stage 5): the date a shipment reaches this checkpoint is
  // no longer typed in by hand — it's computed from the departure date
  // plus the cumulative expected duration of every leg before it (see
  // LaneBuilderPageComponent.builderArrivalDates), so there is nothing to
  // store on the checkpoint itself.
  companyId: number | null;
}

export interface BuilderSegment {
  id: number;
  // The carrier moving cargo across this leg, picked from the companies
  // catalog (feature/carrier-compliance, Stage 2) rather than typed as
  // free text — a carrier is a participant in the compliance picture now,
  // not a label. null means "not yet assigned"; see
  // LaneBuilderPageComponent.updateSegmentCarrier.
  carrierCompanyId: number | null;
  transportMode: string;
  leadTime: string;
  riskScore: number;
  durationHrs: string;
}

export interface LanePerformanceRow {
  laneId: LaneVariantId;
  label: string;
  title: string;
  score: string;
  duration: string;
  stops: number;
  riskLevel: string;
  tone: RiskTone;
  onTimeRate: string;
}

export interface BarChartEntry {
  label: string;
  value: number;
  maxValue: number;
  tone: RiskTone;
  detail: string;
}

export interface TransportLeg {
  carrier: string;
  mode: string;
  iconType: string;
  estimatedTime: string;
  riskScore: number;
  riskLabel: string;
  reliability: string;
  riskTone: RiskTone;
}

export interface ScatterPoint {
  id: string;
  label: string;
  scoreNum: number;
  riskNum: number;
  tone: RiskTone;
  xPct: number;
  yPct: number;
}

// A cold-chain stop whose site storage isn't cold_chain_2_8, or a
// controlled-substance lane whose stop site isn't a
// controlled_substance_vault — see site-attributes.util.ts's
// deriveSiteCapabilityRiskFlags (Task 6). Declared here, not in that util
// file, purely to avoid a models.ts <-> site-attributes.util.ts import
// cycle (RouteRiskProfile below needs this type; site-attributes.util.ts
// needs LaneStop from this file).
export interface SiteCapabilityRiskFlag {
  stopId: number;
  stopName: string;
  kind: 'cold_chain' | 'controlled_substance';
  storageType: string;
  reason: string;
}

export interface RouteRiskProfile {
  riskScore: number;        // 1–10 composite
  healthScore: number;      // 0–100
  riskClass: string;        // 'Low Risk' | 'Medium Risk' | 'High Risk' | 'Critical Risk'
  tone: RiskTone;
  modeRisk: number;         // transport mode contribution
  complexityRisk: number;   // checkpoint count contribution
  reliabilityRisk: number;  // carrier reliability contribution
  lengthRisk: number;       // route length contribution
  backupFactor: number;     // backup availability (can be negative)
  avgReliability: number;   // weighted average reliability 0–100
  backupCount: number;
  // Site-capability contribution (Task 6, feature/ui-fixes-and-route-
  // estimate): a cold-chain stop whose site storage isn't cold_chain_2_8,
  // or a controlled-substance lane whose stop site isn't a
  // controlled_substance_vault — see site-attributes.util.ts. Genuinely
  // affects riskScore/healthScore below, not decorative; siteCapabilityFlags
  // is kept on the profile so the UI can explain WHY, not just show a number.
  siteCapabilityRisk: number;
  siteCapabilityFlags: SiteCapabilityRiskFlag[];
}

// Блок 3: risk explainability model, shared by risk-explanation.service.ts
// (the one place that computes both a verdict AND its explanation — see
// that file's doc comment) and the risk-explanation component that
// displays it. Deliberately generic across domains (operational site-
// capability checks, compliance certification status) and scopes (one
// stop or a whole lane) — the SAME shape either way, so one explanation
// component serves every screen that shows a risk badge.
export type RiskSeverity = 'blocker' | 'major' | 'minor' | 'unknown' | 'positive';

export interface RiskFactor {
  id: string;
  label: string;
  scope: 'lane' | 'stop' | 'leg';
  refId: string | null;
  observed: string;
  expected: string;
  points: number;
  severity: RiskSeverity;
  explanation: string;
}

export type NotEvaluatedReason = 'company_not_linked' | 'carrier_not_assigned' | 'lead_time_missing' | 'no_data';

export interface NotEvaluatedItem {
  scope: 'stop' | 'leg';
  refId: string;
  reason: NotEvaluatedReason;
}

export type RiskVerdictLevel = 'blocked' | 'high' | 'medium' | 'low' | 'insufficient_data';

export interface RiskVerdict {
  level: RiskVerdictLevel;
  score: number;
  coverage: number;
  factors: RiskFactor[];
  notEvaluated: NotEvaluatedItem[];
}

// Блок 4 (round 2): the written, whole-lane "Risk Analysis" report produced
// on Evaluate Compliance click — see lane-risk-analysis.service.ts. Unlike
// RiskVerdict (kept strictly single-domain, per rule 3.2.5), this is a
// deliberate, disclosed synthesis: laneLevel is the WORSE of the
// independently-computed operational and compliance lane-level verdicts
// (a max over two already-final ordinal levels, not a blended score) —
// exactly so a written "bottom line for this lane" question has one
// answer, while every row underneath still names its own domain.
export interface LaneRiskAnalysisStopRow {
  slotKey: string;
  code: string;
  name: string;
  operationalLevel: RiskVerdictLevel;
  complianceLevel: RiskVerdictLevel;
  keyFactor: string;
  complianceCoverage: number | null; // null = this stop has no compliance data at all (no company linked, or lane never evaluated)
}

export interface LaneRiskAnalysisBlockerRow {
  domain: 'Operational' | 'Compliance';
  stopLabel: string;
  label: string;
  explanation: string;
  points: number;
}

export interface LaneRiskAnalysisNotEvaluatedRow {
  stopLabel: string;
  reason: NotEvaluatedReason;
  reasonText: string;
  formFieldHint: string;
}

export interface LaneRiskAnalysisException {
  stopLabel: string;
  reason: string;
  acceptedAt: string;
}

export interface LaneRiskAnalysisEtaRow {
  stopLabel: string;
  etaHoursFromAssessment: number | null;
  etaLabel: string;
}

export interface LaneRiskAnalysisServiceLevelOutcome {
  serviceLevel: string;
  serviceLevelHours: number | null;
  totalLeadTimeHours: number | null;
  withinServiceLevel: boolean | null;
  overageHours: number | null;
}

export interface LaneRiskAnalysis {
  generatedAt: string;
  rulesVersion: string;
  laneLevel: RiskVerdictLevel;
  decidingSummary: string;
  stopRows: LaneRiskAnalysisStopRow[];
  blockers: LaneRiskAnalysisBlockerRow[];
  notEvaluated: LaneRiskAnalysisNotEvaluatedRow[];
  acceptedExceptions: LaneRiskAnalysisException[];
  etaRows: LaneRiskAnalysisEtaRow[];
  serviceLevelOutcome: LaneRiskAnalysisServiceLevelOutcome;
}

export interface ComparisonBar {
  metric: string;
  primaryValue: number;
  backupValue: number;
  primaryLabel: string;
  backupLabel: string;
  unit: string;
  lowerIsBetter: boolean;
  primaryPct: number;
  backupPct: number;
}

export interface StatusBreakdownItem {
  label: string;
  count: number;
  percentage: number;
  tone: RiskTone;
}

export interface LaneGroup {
  id: LaneGroupId;
  label: string;
  description: string;
  primaryRouteId: LaneVariantId;
  alternativeRouteIds: readonly LaneVariantId[];
  origin: string;
  destination: string;
  tags: readonly string[];
}

export interface LaneGroupEntry {
  group: LaneGroup;
  primary: LaneVariant;
  alternatives: LaneVariant[];
  groupStatus: GroupStatus;
  recommended: LaneVariant | null;
  issueText: string | null;
}

export interface CustomGroup {
  id: string;
  label: string;
  origin: string;
  destination: string;
}

export function cloneLaneStops(stops: LaneStop[]): LaneStop[] {
  return stops.map((stop) => ({
    ...stop,
    planItems: stop.planItems.map((item) => ({ ...item })),
  }));
}

export function cloneReports(rows: ReportRow[]): ReportRow[] {
  return rows.map((row) => ({ ...row }));
}
