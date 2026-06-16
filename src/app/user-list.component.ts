import { CommonModule } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  inject,
  signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, NavigationEnd, Router } from '@angular/router';
import { filter } from 'rxjs';

type SectionKey = 'auth' | 'lane-builder' | 'lane-editor' | 'analysis' | 'lane-overview' | 'all-lanes';
type RiskTone = 'positive' | 'warning' | 'negative' | 'neutral';
type ToastTone = 'success' | 'warning' | 'info';
type ReportViewMode = 'default' | 'updated' | 'status' | 'owner';
type AnalysisRange = '30d' | '90d' | '1y';
type AuthMode = 'create' | 'login';
type LaneVariantId = string;
type LaneGroupId = string;
interface MapViewBox { x: number; y: number; w: number; h: number }
interface MapHub { code: string; city: string; country: string; px: number; py: number; loc: LogisticsLocation }
type MapPointKind = 'start' | 'waypoint' | 'destination';
type GroupStatus = 'healthy' | 'warning' | 'disrupted';

interface RouteConfig {
  originLocation: string;
  originSite: string;
  destinationLocation: string;
  destinationSite: string;
  temperature: string;
  serviceLevel: string;
}

interface PlanItem {
  label: string;
  detail: string;
  status: string;
  tone: RiskTone;
}

interface LaneStop {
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
  reliability?: string;
  alertNote?: string;
  planItems: PlanItem[];
}

interface LaneStopDraft {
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
  reliability: string;
  summary: string;
  planNotes: string;
}

interface ReportRow {
  id: number;
  name: string;
  owner: string;
  status: string;
  variance: string;
  varianceTone: RiskTone;
  updatedOn: string;
  updatedLabel: string;
}

interface ReportDraft {
  name: string;
  owner: string;
  status: string;
  variance: string;
  updatedOn: string;
}

interface MetricCard {
  label: string;
  value: string;
  detail: string;
  tone: RiskTone;
}

interface AnalysisAlert {
  title: string;
  detail: string;
  priority: 'high' | 'medium' | 'low';
}

interface ToastMessage {
  message: string;
  tone: ToastTone;
}

interface NavItem {
  key: Exclude<SectionKey, 'auth'>;
  label: string;
}

interface AuthFeature {
  title: string;
  detail: string;
}

interface PageMeta {
  eyebrow: string;
  title: string;
  subtitle: string;
}

interface ScheduleEvent {
  name: string;
  detail: string;
  status: string;
  tone: RiskTone;
  timestamp: string;
}

interface AlternativeRoute {
  laneId: LaneVariantId;
  title: string;
  detail: string;
  duration: string;
  score: string;
  tone: RiskTone;
  actionLabel: string;
}

interface LaneVariant {
  id: LaneVariantId;
  label: string;
  title: string;
  shipmentId: string;
  score: string;
  duration: string;
  tone: RiskTone;
  summary: string;
  stops: LaneStop[];
  isCustom?: boolean;
  groupId?: LaneGroupId;
  priority?: string;
  laneStatus?: string;
}

interface LaneMapPoint {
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

interface GeoCoordinate {
  latitude: number;
  longitude: number;
}

type GeoJsonPosition = [number, number];
type GeoJsonLinearRing = GeoJsonPosition[];
type GeoJsonPolygonCoordinates = GeoJsonLinearRing[];

interface GeoJsonPolygonGeometry {
  type: 'Polygon';
  coordinates: GeoJsonPolygonCoordinates;
}

interface GeoJsonMultiPolygonGeometry {
  type: 'MultiPolygon';
  coordinates: GeoJsonPolygonCoordinates[];
}

type GeoJsonGeometry = GeoJsonPolygonGeometry | GeoJsonMultiPolygonGeometry;

interface GeoJsonFeatureCollection {
  features?: Array<{
    geometry?: GeoJsonGeometry | null;
  }>;
}

interface LaneDraft {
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
  shipmentId: string;
  priority: string;
  laneStatus: string;
}

type LogisticsRegion = 'Europe' | 'North America' | 'South America' | 'Asia' | 'Middle East' | 'Africa' | 'Oceania';

interface LogisticsLocation {
  city: string;
  country: string;
  region: LogisticsRegion;
  code: string;
  lat: number;
  lon: number;
  searchTerms: readonly string[];
}

interface BuilderCheckpoint {
  id: number;
  query: string;
  location: LogisticsLocation | null;
  temperature: string;
  certification: string;
}

interface BuilderSegment {
  id: number;
  carrier: string;
  transportMode: string;
  leadTime: string;
  riskScore: number;
  reliability: string;
  durationHrs: string;
}

interface LanePerformanceRow {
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

interface BarChartEntry {
  label: string;
  value: number;
  maxValue: number;
  tone: RiskTone;
  detail: string;
}

interface TransportLeg {
  carrier: string;
  mode: string;
  iconType: string;
  estimatedTime: string;
  riskScore: number;
  riskLabel: string;
  reliability: string;
  riskTone: RiskTone;
}

interface ScatterPoint {
  id: string;
  label: string;
  scoreNum: number;
  riskNum: number;
  tone: RiskTone;
  xPct: number;
  yPct: number;
}

interface RouteRiskProfile {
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
}

interface ComparisonBar {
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

interface StatusBreakdownItem {
  label: string;
  count: number;
  percentage: number;
  tone: RiskTone;
}

interface LaneGroup {
  id: LaneGroupId;
  label: string;
  description: string;
  primaryRouteId: LaneVariantId;
  alternativeRouteIds: readonly LaneVariantId[];
  origin: string;
  destination: string;
  tags: readonly string[];
}

interface LaneGroupEntry {
  group: LaneGroup;
  primary: LaneVariant;
  alternatives: LaneVariant[];
  groupStatus: GroupStatus;
  recommended: LaneVariant | null;
  issueText: string | null;
}

interface CustomGroup {
  id: string;
  label: string;
  origin: string;
  destination: string;
}

type BuilderMode = 'new-group' | 'add-to-group';

const SESSION_STORAGE_KEY = 'aviso-portal-session';
const ROUTE_CONFIG_STORAGE_KEY = 'aviso-route-config';
const LANE_STORAGE_KEY = 'aviso-lane-stops';
const REPORT_STORAGE_KEY = 'aviso-report-rows';
const CUSTOM_LANE_STORAGE_KEY = 'aviso-custom-lanes';
const CUSTOM_GROUPS_STORAGE_KEY = 'aviso-custom-groups';
const ACTIVE_LANE_STORAGE_KEY = 'aviso-active-lane';
const LANE_PROPERTY_OVERRIDES_KEY = 'aviso-lane-property-overrides';
const CUSTOM_BUILTIN_STOPS_KEY = 'aviso-custom-builtin-stops';

const DEFAULT_LANE_GROUPS: readonly LaneGroup[] = [
  {
    id: 'group-a',
    label: 'Trans-Atlantic Primary',
    description: 'Standard cold-chain routing from Brussels to Los Angeles via US East Coast hubs. JFK serves as the primary transfer point with Chicago and Atlanta as certified fallbacks.',
    primaryRouteId: 'main',
    alternativeRouteIds: ['lane-2', 'lane-3'],
    origin: 'Brussels, Belgium',
    destination: 'Los Angeles, USA',
    tags: ['Cold Chain', 'GDP', 'IATA CEIV'],
  },
  {
    id: 'group-b',
    label: 'Trans-Atlantic via EU Hub',
    description: 'European hub-first routing with Amsterdam as primary export node. Includes Dallas fallback and premium direct charter for time-critical shipments.',
    primaryRouteId: 'lane-4',
    alternativeRouteIds: ['lane-5', 'lane-6'],
    origin: 'Brussels, Belgium',
    destination: 'Los Angeles, USA',
    tags: ['EU Hub Routing', 'Charter Option'],
  },
  {
    id: 'group-c',
    label: 'US East Coast — Boston Pharma',
    description: 'Dedicated cold-chain corridor from Brussels to Boston serving the New England biotech cluster. JFK is the primary US entry point with a streamlined direct backup route to Boston Logan.',
    primaryRouteId: 'lane-7',
    alternativeRouteIds: ['lane-8'],
    origin: 'Brussels, Belgium',
    destination: 'Boston, USA',
    tags: ['Cold Chain', 'Biotech', 'GDP'],
  },
  {
    id: 'group-d',
    label: 'EU Distribution — Frankfurt Hub',
    description: 'Short-haul intra-European distribution routing through Amsterdam or Paris cross-dock hubs into the Frankfurt pharmaceutical distribution center for Central European hospital supply.',
    primaryRouteId: 'lane-9',
    alternativeRouteIds: ['lane-10'],
    origin: 'Brussels, Belgium',
    destination: 'Frankfurt, Germany',
    tags: ['EU Distribution', 'GDP', 'Cross-Dock'],
  },
  {
    id: 'group-e',
    label: 'Asia-Pacific — Sydney Express',
    description: 'Long-haul certified cold-chain corridor from Brussels to Sydney via Dubai and Singapore hubs. TGA-compliant routing for Australian pharmaceutical distribution networks.',
    primaryRouteId: 'lane-11',
    alternativeRouteIds: ['lane-12'],
    origin: 'Brussels, Belgium',
    destination: 'Sydney, Australia',
    tags: ['Cold Chain', 'Long Haul', 'TGA Compliant'],
  },
  {
    id: 'group-f',
    label: 'Nordic Pharma — Stockholm Lane',
    description: 'Nordic distribution corridor from Brussels to Stockholm via Amsterdam or Frankfurt. Includes an emergency CDG–Copenhagen relay for situations where direct northern connections are unavailable.',
    primaryRouteId: 'lane-13',
    alternativeRouteIds: ['lane-14', 'lane-15'],
    origin: 'Brussels, Belgium',
    destination: 'Stockholm, Sweden',
    tags: ['GDP', 'Nordic Distribution', 'CEIV'],
  },
  {
    id: 'group-g',
    label: 'Middle East & India — Mumbai Lane',
    description: 'Gulf-region and Indian subcontinent corridor connecting Brussels to Mumbai via Dubai or Doha hubs. CDSCO-certified cold-chain routing for Western India pharmaceutical distribution.',
    primaryRouteId: 'lane-16',
    alternativeRouteIds: ['lane-17'],
    origin: 'Brussels, Belgium',
    destination: 'Mumbai, India',
    tags: ['GDP', 'CDSCO Certified', 'Gulf Hub'],
  },
];

const MAP_VIEWBOX_WIDTH = 360;
const MAP_VIEWBOX_HEIGHT = 220;

// ── Risk engine constants ────────────────────────────────────────────────────
// Keyword → base risk value (1–10). First match wins (ordered least→most risky).
const TRANSPORT_MODE_RISK_MAP: ReadonlyArray<readonly [string, number]> = [
  ['rail', 3],
  ['road', 4], ['truck', 4], ['ground', 4], ['van', 4], ['courier', 4],
  ['air', 5], ['flight', 5], ['aviation', 5],
  ['sea', 6], ['ocean', 6], ['ship', 6], ['vessel', 6], ['ferry', 6],
  ['multimodal', 7], ['multi-modal', 7], ['intermodal', 7],
] as const;
const WORLD_LAND_ASSET_PATH = '/world-land.geojson';
const WORLD_COUNTRY_ASSET_PATH = '/world-countries.geojson';

const SECTION_LABELS: Record<SectionKey, string> = {
  auth: 'Portal Access',
  'lane-builder': 'Lane Builder',
  'lane-editor': 'Lane Editor',
  analysis: 'Analysis',
  'lane-overview': 'Lane Overview',
  'all-lanes': 'All Lanes',
};

const LOGISTICS_LOCATIONS: readonly LogisticsLocation[] = [
  // ─── Europe ──────────────────────────────────────────────────────────────
  { city: 'Amsterdam', country: 'Netherlands', region: 'Europe', code: 'AMS', lat: 52.308, lon: 4.7642, searchTerms: ['amsterdam', 'ams', 'schiphol', 'netherlands'] },
  { city: 'Rotterdam', country: 'Netherlands', region: 'Europe', code: 'RTM', lat: 51.9244, lon: 4.4777, searchTerms: ['rotterdam', 'rtm', 'netherlands'] },
  { city: 'Eindhoven', country: 'Netherlands', region: 'Europe', code: 'EIN', lat: 51.4416, lon: 5.4697, searchTerms: ['eindhoven', 'ein', 'netherlands'] },
  { city: 'Brussels', country: 'Belgium', region: 'Europe', code: 'BRU', lat: 50.901, lon: 4.4844, searchTerms: ['brussels', 'bru', 'bruxelles', 'belgium', 'zaventem'] },
  { city: 'Antwerp', country: 'Belgium', region: 'Europe', code: 'ANR', lat: 51.2213, lon: 4.4051, searchTerms: ['antwerp', 'anr', 'antwerpen', 'belgium'] },
  { city: 'Liège', country: 'Belgium', region: 'Europe', code: 'LGG', lat: 50.6381, lon: 5.4454, searchTerms: ['liège', 'liege', 'lgg', 'belgium'] },
  { city: 'Frankfurt', country: 'Germany', region: 'Europe', code: 'FRA', lat: 50.0379, lon: 8.5622, searchTerms: ['frankfurt', 'fra', 'germany', 'fraport'] },
  { city: 'Hamburg', country: 'Germany', region: 'Europe', code: 'HAM', lat: 53.6304, lon: 9.9882, searchTerms: ['hamburg', 'ham', 'germany'] },
  { city: 'Munich', country: 'Germany', region: 'Europe', code: 'MUC', lat: 48.3538, lon: 11.7861, searchTerms: ['munich', 'muc', 'münchen', 'muenchen', 'germany'] },
  { city: 'Berlin', country: 'Germany', region: 'Europe', code: 'BER', lat: 52.3667, lon: 13.5033, searchTerms: ['berlin', 'ber', 'germany'] },
  { city: 'Düsseldorf', country: 'Germany', region: 'Europe', code: 'DUS', lat: 51.2895, lon: 6.7668, searchTerms: ['düsseldorf', 'dusseldorf', 'dus', 'germany'] },
  { city: 'Paris', country: 'France', region: 'Europe', code: 'CDG', lat: 49.0097, lon: 2.5479, searchTerms: ['paris', 'cdg', 'charles de gaulle', 'france'] },
  { city: 'Lyon', country: 'France', region: 'Europe', code: 'LYS', lat: 45.7256, lon: 5.0811, searchTerms: ['lyon', 'lys', 'france'] },
  { city: 'Marseille', country: 'France', region: 'Europe', code: 'MRS', lat: 43.4365, lon: 5.215, searchTerms: ['marseille', 'mrs', 'france'] },
  { city: 'London', country: 'United Kingdom', region: 'Europe', code: 'LHR', lat: 51.4775, lon: -0.4614, searchTerms: ['london', 'lhr', 'heathrow', 'uk', 'england'] },
  { city: 'Manchester', country: 'United Kingdom', region: 'Europe', code: 'MAN', lat: 53.3537, lon: -2.275, searchTerms: ['manchester', 'man', 'uk', 'england'] },
  { city: 'Birmingham', country: 'United Kingdom', region: 'Europe', code: 'BHX', lat: 52.4539, lon: -1.748, searchTerms: ['birmingham', 'bhx', 'uk', 'england'] },
  { city: 'Zurich', country: 'Switzerland', region: 'Europe', code: 'ZRH', lat: 47.4647, lon: 8.5492, searchTerms: ['zurich', 'zrh', 'zürich', 'switzerland'] },
  { city: 'Geneva', country: 'Switzerland', region: 'Europe', code: 'GVA', lat: 46.2381, lon: 6.109, searchTerms: ['geneva', 'gva', 'genève', 'switzerland'] },
  { city: 'Milan', country: 'Italy', region: 'Europe', code: 'MXP', lat: 45.6306, lon: 8.7231, searchTerms: ['milan', 'mxp', 'milano', 'malpensa', 'italy'] },
  { city: 'Rome', country: 'Italy', region: 'Europe', code: 'FCO', lat: 41.8005, lon: 12.2388, searchTerms: ['rome', 'fco', 'roma', 'fiumicino', 'italy'] },
  { city: 'Madrid', country: 'Spain', region: 'Europe', code: 'MAD', lat: 40.4983, lon: -3.5676, searchTerms: ['madrid', 'mad', 'spain', 'barajas'] },
  { city: 'Barcelona', country: 'Spain', region: 'Europe', code: 'BCN', lat: 41.2971, lon: 2.0785, searchTerms: ['barcelona', 'bcn', 'spain'] },
  { city: 'Warsaw', country: 'Poland', region: 'Europe', code: 'WAW', lat: 52.1657, lon: 20.9671, searchTerms: ['warsaw', 'waw', 'warszawa', 'poland'] },
  { city: 'Kraków', country: 'Poland', region: 'Europe', code: 'KRK', lat: 50.0777, lon: 19.7848, searchTerms: ['kraków', 'krakow', 'krk', 'poland'] },
  { city: 'Stockholm', country: 'Sweden', region: 'Europe', code: 'ARN', lat: 59.6519, lon: 17.9186, searchTerms: ['stockholm', 'arn', 'arlanda', 'sweden'] },
  { city: 'Gothenburg', country: 'Sweden', region: 'Europe', code: 'GOT', lat: 57.6628, lon: 12.2798, searchTerms: ['gothenburg', 'got', 'göteborg', 'sweden'] },
  { city: 'Copenhagen', country: 'Denmark', region: 'Europe', code: 'CPH', lat: 55.618, lon: 12.6508, searchTerms: ['copenhagen', 'cph', 'kastrup', 'denmark', 'københavn'] },
  { city: 'Helsinki', country: 'Finland', region: 'Europe', code: 'HEL', lat: 60.3172, lon: 24.9633, searchTerms: ['helsinki', 'hel', 'vantaa', 'finland'] },
  { city: 'Oslo', country: 'Norway', region: 'Europe', code: 'OSL', lat: 60.1976, lon: 11.1004, searchTerms: ['oslo', 'osl', 'gardermoen', 'norway'] },
  { city: 'Prague', country: 'Czech Republic', region: 'Europe', code: 'PRG', lat: 50.1008, lon: 14.26, searchTerms: ['prague', 'prg', 'praha', 'czech', 'czechia'] },
  { city: 'Budapest', country: 'Hungary', region: 'Europe', code: 'BUD', lat: 47.4298, lon: 19.2611, searchTerms: ['budapest', 'bud', 'hungary'] },
  { city: 'Vienna', country: 'Austria', region: 'Europe', code: 'VIE', lat: 48.1103, lon: 16.5697, searchTerms: ['vienna', 'vie', 'wien', 'austria'] },
  { city: 'Lisbon', country: 'Portugal', region: 'Europe', code: 'LIS', lat: 38.7742, lon: -9.1342, searchTerms: ['lisbon', 'lis', 'lisboa', 'portugal'] },
  { city: 'Athens', country: 'Greece', region: 'Europe', code: 'ATH', lat: 37.9364, lon: 23.9445, searchTerms: ['athens', 'ath', 'greece', 'eleftherios'] },
  // ─── North America ──────────────────────────────────────────────────────
  { city: 'New York', country: 'United States', region: 'North America', code: 'JFK', lat: 40.6413, lon: -73.7781, searchTerms: ['new york', 'jfk', 'kennedy', 'nyc', 'usa', 'us'] },
  { city: 'Los Angeles', country: 'United States', region: 'North America', code: 'LAX', lat: 33.9416, lon: -118.4085, searchTerms: ['los angeles', 'lax', 'la', 'california', 'usa'] },
  { city: 'Chicago', country: 'United States', region: 'North America', code: 'ORD', lat: 41.9742, lon: -87.9073, searchTerms: ['chicago', 'ord', "o'hare", 'illinois', 'usa'] },
  { city: 'Dallas', country: 'United States', region: 'North America', code: 'DFW', lat: 32.8998, lon: -97.0403, searchTerms: ['dallas', 'dfw', 'fort worth', 'texas', 'usa'] },
  { city: 'Miami', country: 'United States', region: 'North America', code: 'MIA', lat: 25.7959, lon: -80.287, searchTerms: ['miami', 'mia', 'florida', 'usa'] },
  { city: 'Atlanta', country: 'United States', region: 'North America', code: 'ATL', lat: 33.6407, lon: -84.4277, searchTerms: ['atlanta', 'atl', 'georgia', 'usa'] },
  { city: 'Boston', country: 'United States', region: 'North America', code: 'BOS', lat: 42.3656, lon: -71.0096, searchTerms: ['boston', 'bos', 'massachusetts', 'usa', 'logan'] },
  { city: 'Houston', country: 'United States', region: 'North America', code: 'IAH', lat: 29.9902, lon: -95.3368, searchTerms: ['houston', 'iah', 'texas', 'usa'] },
  { city: 'Seattle', country: 'United States', region: 'North America', code: 'SEA', lat: 47.4502, lon: -122.3088, searchTerms: ['seattle', 'sea', 'washington', 'usa'] },
  { city: 'San Francisco', country: 'United States', region: 'North America', code: 'SFO', lat: 37.6213, lon: -122.379, searchTerms: ['san francisco', 'sfo', 'california', 'usa', 'sf'] },
  { city: 'Toronto', country: 'Canada', region: 'North America', code: 'YYZ', lat: 43.6777, lon: -79.6248, searchTerms: ['toronto', 'yyz', 'pearson', 'ontario', 'canada'] },
  { city: 'Vancouver', country: 'Canada', region: 'North America', code: 'YVR', lat: 49.1967, lon: -123.1815, searchTerms: ['vancouver', 'yvr', 'british columbia', 'canada'] },
  { city: 'Montreal', country: 'Canada', region: 'North America', code: 'YUL', lat: 45.4705, lon: -73.7408, searchTerms: ['montreal', 'yul', 'québec', 'canada'] },
  { city: 'Mexico City', country: 'Mexico', region: 'North America', code: 'MEX', lat: 19.4363, lon: -99.0721, searchTerms: ['mexico city', 'mex', 'cdmx', 'mexico'] },
  { city: 'Monterrey', country: 'Mexico', region: 'North America', code: 'MTY', lat: 25.7785, lon: -100.1065, searchTerms: ['monterrey', 'mty', 'mexico'] },
  // ─── Asia ───────────────────────────────────────────────────────────────
  { city: 'Shanghai', country: 'China', region: 'Asia', code: 'PVG', lat: 31.1443, lon: 121.8083, searchTerms: ['shanghai', 'pvg', 'pudong', 'china'] },
  { city: 'Beijing', country: 'China', region: 'Asia', code: 'PEK', lat: 40.0799, lon: 116.5847, searchTerms: ['beijing', 'pek', 'capital', 'china', 'peking'] },
  { city: 'Shenzhen', country: 'China', region: 'Asia', code: 'SZX', lat: 22.6393, lon: 113.8105, searchTerms: ['shenzhen', 'szx', 'china'] },
  { city: 'Guangzhou', country: 'China', region: 'Asia', code: 'CAN', lat: 23.3924, lon: 113.2988, searchTerms: ['guangzhou', 'can', 'canton', 'china'] },
  { city: 'Hong Kong', country: 'Hong Kong SAR', region: 'Asia', code: 'HKG', lat: 22.308, lon: 113.9185, searchTerms: ['hong kong', 'hkg', 'hk', 'chek lap kok'] },
  { city: 'Chengdu', country: 'China', region: 'Asia', code: 'CTU', lat: 30.5785, lon: 103.9471, searchTerms: ['chengdu', 'ctu', 'sichuan', 'china'] },
  { city: 'Tokyo', country: 'Japan', region: 'Asia', code: 'NRT', lat: 35.772, lon: 140.3929, searchTerms: ['tokyo', 'nrt', 'narita', 'japan'] },
  { city: 'Osaka', country: 'Japan', region: 'Asia', code: 'KIX', lat: 34.4272, lon: 135.244, searchTerms: ['osaka', 'kix', 'kansai', 'japan'] },
  { city: 'Nagoya', country: 'Japan', region: 'Asia', code: 'NGO', lat: 34.8583, lon: 136.8045, searchTerms: ['nagoya', 'ngo', 'chubu', 'japan'] },
  { city: 'Seoul', country: 'South Korea', region: 'Asia', code: 'ICN', lat: 37.4602, lon: 126.4407, searchTerms: ['seoul', 'icn', 'incheon', 'korea', 'south korea'] },
  { city: 'Busan', country: 'South Korea', region: 'Asia', code: 'PUS', lat: 35.1795, lon: 128.9384, searchTerms: ['busan', 'pus', 'korea'] },
  { city: 'Singapore', country: 'Singapore', region: 'Asia', code: 'SIN', lat: 1.3644, lon: 103.9915, searchTerms: ['singapore', 'sin', 'changi'] },
  { city: 'Mumbai', country: 'India', region: 'Asia', code: 'BOM', lat: 19.0896, lon: 72.8656, searchTerms: ['mumbai', 'bom', 'bombay', 'india'] },
  { city: 'Delhi', country: 'India', region: 'Asia', code: 'DEL', lat: 28.5562, lon: 77.1, searchTerms: ['delhi', 'del', 'new delhi', 'india'] },
  { city: 'Chennai', country: 'India', region: 'Asia', code: 'MAA', lat: 12.9941, lon: 80.1709, searchTerms: ['chennai', 'maa', 'madras', 'india'] },
  { city: 'Bangalore', country: 'India', region: 'Asia', code: 'BLR', lat: 13.1986, lon: 77.7066, searchTerms: ['bangalore', 'blr', 'bengaluru', 'india'] },
  { city: 'Bangkok', country: 'Thailand', region: 'Asia', code: 'BKK', lat: 13.6811, lon: 100.7476, searchTerms: ['bangkok', 'bkk', 'suvarnabhumi', 'thailand'] },
  { city: 'Ho Chi Minh City', country: 'Vietnam', region: 'Asia', code: 'SGN', lat: 10.8187, lon: 106.652, searchTerms: ['ho chi minh', 'sgn', 'saigon', 'vietnam', 'hcmc'] },
  { city: 'Hanoi', country: 'Vietnam', region: 'Asia', code: 'HAN', lat: 21.2187, lon: 105.8047, searchTerms: ['hanoi', 'han', 'noi bai', 'vietnam'] },
  { city: 'Kuala Lumpur', country: 'Malaysia', region: 'Asia', code: 'KUL', lat: 2.7456, lon: 101.7072, searchTerms: ['kuala lumpur', 'kul', 'klia', 'malaysia', 'kl'] },
  { city: 'Jakarta', country: 'Indonesia', region: 'Asia', code: 'CGK', lat: -6.1275, lon: 106.6537, searchTerms: ['jakarta', 'cgk', 'soekarno', 'indonesia'] },
  { city: 'Taipei', country: 'Taiwan', region: 'Asia', code: 'TPE', lat: 25.0777, lon: 121.2327, searchTerms: ['taipei', 'tpe', 'taoyuan', 'taiwan'] },
  // ─── Middle East ────────────────────────────────────────────────────────
  { city: 'Dubai', country: 'UAE', region: 'Middle East', code: 'DXB', lat: 25.2532, lon: 55.3657, searchTerms: ['dubai', 'dxb', 'uae', 'emirates'] },
  { city: 'Abu Dhabi', country: 'UAE', region: 'Middle East', code: 'AUH', lat: 24.433, lon: 54.651, searchTerms: ['abu dhabi', 'auh', 'uae', 'emirates'] },
  { city: 'Doha', country: 'Qatar', region: 'Middle East', code: 'DOH', lat: 25.2731, lon: 51.6081, searchTerms: ['doha', 'doh', 'qatar', 'hamad'] },
  { city: 'Riyadh', country: 'Saudi Arabia', region: 'Middle East', code: 'RUH', lat: 24.9578, lon: 46.6989, searchTerms: ['riyadh', 'ruh', 'saudi', 'arabia'] },
  { city: 'Istanbul', country: 'Turkey', region: 'Middle East', code: 'IST', lat: 41.2753, lon: 28.7519, searchTerms: ['istanbul', 'ist', 'turkey'] },
  // ─── Africa ─────────────────────────────────────────────────────────────
  { city: 'Johannesburg', country: 'South Africa', region: 'Africa', code: 'JNB', lat: -26.1367, lon: 28.2411, searchTerms: ['johannesburg', 'jnb', 'or tambo', 'south africa', 'joburg'] },
  { city: 'Cape Town', country: 'South Africa', region: 'Africa', code: 'CPT', lat: -33.9715, lon: 18.6021, searchTerms: ['cape town', 'cpt', 'south africa'] },
  { city: 'Nairobi', country: 'Kenya', region: 'Africa', code: 'NBO', lat: -1.3192, lon: 36.9275, searchTerms: ['nairobi', 'nbo', 'kenya', 'jomo kenyatta'] },
  { city: 'Lagos', country: 'Nigeria', region: 'Africa', code: 'LOS', lat: 6.5774, lon: 3.3212, searchTerms: ['lagos', 'los', 'nigeria', 'murtala'] },
  { city: 'Cairo', country: 'Egypt', region: 'Africa', code: 'CAI', lat: 30.1219, lon: 31.4056, searchTerms: ['cairo', 'cai', 'egypt'] },
  { city: 'Addis Ababa', country: 'Ethiopia', region: 'Africa', code: 'ADD', lat: 8.9779, lon: 38.7993, searchTerms: ['addis ababa', 'add', 'ethiopia', 'bole'] },
  // ─── South America ──────────────────────────────────────────────────────
  { city: 'São Paulo', country: 'Brazil', region: 'South America', code: 'GRU', lat: -23.4356, lon: -46.4731, searchTerms: ['são paulo', 'sao paulo', 'gru', 'guarulhos', 'brazil', 'brasil'] },
  { city: 'Buenos Aires', country: 'Argentina', region: 'South America', code: 'EZE', lat: -34.8222, lon: -58.5358, searchTerms: ['buenos aires', 'eze', 'ezeiza', 'argentina'] },
  { city: 'Santiago', country: 'Chile', region: 'South America', code: 'SCL', lat: -33.393, lon: -70.7859, searchTerms: ['santiago', 'scl', 'chile'] },
  { city: 'Bogotá', country: 'Colombia', region: 'South America', code: 'BOG', lat: 4.7016, lon: -74.1469, searchTerms: ['bogotá', 'bogota', 'bog', 'colombia'] },
  // ─── Oceania ────────────────────────────────────────────────────────────
  { city: 'Sydney', country: 'Australia', region: 'Oceania', code: 'SYD', lat: -33.9399, lon: 151.1753, searchTerms: ['sydney', 'syd', 'australia', 'kingsford'] },
  { city: 'Melbourne', country: 'Australia', region: 'Oceania', code: 'MEL', lat: -37.669, lon: 144.841, searchTerms: ['melbourne', 'mel', 'australia', 'tullamarine'] },
  { city: 'Brisbane', country: 'Australia', region: 'Oceania', code: 'BNE', lat: -27.3842, lon: 153.1175, searchTerms: ['brisbane', 'bne', 'australia'] },
  { city: 'Auckland', country: 'New Zealand', region: 'Oceania', code: 'AKL', lat: -37.0082, lon: 174.785, searchTerms: ['auckland', 'akl', 'new zealand'] },
];

const GEO_COORDINATE_LOOKUP: Array<{ keywords: readonly string[]; coordinate: GeoCoordinate }> = [
  {
    keywords: ['bru-air', 'brussels airport', 'zaventem', 'brussels', 'bruxelles'],
    coordinate: { latitude: 50.901, longitude: 4.4844 },
  },
  {
    keywords: ['bru-wh', 'pharma hub brussels'],
    coordinate: { latitude: 50.8503, longitude: 4.3517 },
  },
  {
    keywords: ['ams-hub', 'amsterdam', 'amsterdam airport', 'schiphol', 'ams'],
    coordinate: { latitude: 52.3105, longitude: 4.7683 },
  },
  {
    keywords: ['jfk-hub', 'jfk international airport', 'john f kennedy'],
    coordinate: { latitude: 40.6413, longitude: -73.7781 },
  },
  {
    keywords: ['ord-hub', "o'hare", 'chicago'],
    coordinate: { latitude: 41.9742, longitude: -87.9073 },
  },
  {
    keywords: ['atl-hub', 'hartsfield-jackson', 'atlanta'],
    coordinate: { latitude: 33.6407, longitude: -84.4277 },
  },
  {
    keywords: ['dfw-hub', 'dallas airport', 'dallas'],
    coordinate: { latitude: 32.8998, longitude: -97.0403 },
  },
  {
    keywords: ['lax-dc', 'lax distribution center', 'los angeles'],
    coordinate: { latitude: 33.9416, longitude: -118.4085 },
  },
  {
    keywords: ['air-cht', 'direct air charter', 'atlantic pharma corridor'],
    coordinate: { latitude: 45.2, longitude: -33.5 },
  },
  {
    keywords: ['paris', 'cdg'],
    coordinate: { latitude: 49.0097, longitude: 2.5479 },
  },
  {
    keywords: ['london', 'heathrow'],
    coordinate: { latitude: 51.47, longitude: -0.4543 },
  },
  {
    keywords: ['frankfurt', 'fra'],
    coordinate: { latitude: 50.0379, longitude: 8.5622 },
  },
  {
    keywords: ['boston', 'logan', 'bos-air', 'bos-dc'],
    coordinate: { latitude: 42.3656, longitude: -71.0096 },
  },
  {
    keywords: ['stockholm', 'arlanda', 'arn-hub', 'arn-dc', 'sto-dc'],
    coordinate: { latitude: 59.6519, longitude: 17.9186 },
  },
  {
    keywords: ['copenhagen', 'kastrup', 'cph-hub'],
    coordinate: { latitude: 55.618, longitude: 12.6508 },
  },
  {
    keywords: ['dubai', 'dxb'],
    coordinate: { latitude: 25.2532, longitude: 55.3657 },
  },
  {
    keywords: ['doha'],
    coordinate: { latitude: 25.2731, longitude: 51.6081 },
  },
  {
    keywords: ['mumbai'],
    coordinate: { latitude: 19.0896, longitude: 72.8656 },
  },
  {
    keywords: ['delhi'],
    coordinate: { latitude: 28.5562, longitude: 77.1 },
  },
  {
    keywords: ['singapore'],
    coordinate: { latitude: 1.3644, longitude: 103.9915 },
  },
  {
    keywords: ['hong kong'],
    coordinate: { latitude: 22.308, longitude: 113.9185 },
  },
  {
    keywords: ['shanghai'],
    coordinate: { latitude: 31.1443, longitude: 121.8083 },
  },
  {
    keywords: ['tokyo'],
    coordinate: { latitude: 35.5494, longitude: 139.7798 },
  },
  {
    keywords: ['sydney'],
    coordinate: { latitude: -33.9399, longitude: 151.1753 },
  },
  {
    keywords: ['johannesburg'],
    coordinate: { latitude: -26.1337, longitude: 28.242 },
  },
  {
    keywords: ['lagos'],
    coordinate: { latitude: 6.5774, longitude: 3.3212 },
  },
  {
    keywords: ['sao paulo'],
    coordinate: { latitude: -23.4356, longitude: -46.4731 },
  },
  {
    keywords: ['belgium'],
    coordinate: { latitude: 50.5039, longitude: 4.4699 },
  },
  {
    keywords: ['netherlands'],
    coordinate: { latitude: 52.1326, longitude: 5.2913 },
  },
  {
    keywords: ['france'],
    coordinate: { latitude: 46.2276, longitude: 2.2137 },
  },
  {
    keywords: ['germany'],
    coordinate: { latitude: 51.1657, longitude: 10.4515 },
  },
  {
    keywords: ['united kingdom', 'uk'],
    coordinate: { latitude: 55.3781, longitude: -3.436 },
  },
  {
    keywords: ['usa', 'united states'],
    coordinate: { latitude: 39.8283, longitude: -98.5795 },
  },
  {
    keywords: ['canada'],
    coordinate: { latitude: 56.1304, longitude: -106.3468 },
  },
  {
    keywords: ['mexico'],
    coordinate: { latitude: 23.6345, longitude: -102.5528 },
  },
  {
    keywords: ['uae'],
    coordinate: { latitude: 23.4241, longitude: 53.8478 },
  },
  {
    keywords: ['qatar'],
    coordinate: { latitude: 25.3548, longitude: 51.1839 },
  },
  {
    keywords: ['india'],
    coordinate: { latitude: 20.5937, longitude: 78.9629 },
  },
  {
    keywords: ['japan'],
    coordinate: { latitude: 36.2048, longitude: 138.2529 },
  },
  {
    keywords: ['australia'],
    coordinate: { latitude: -25.2744, longitude: 133.7751 },
  },
  {
    keywords: ['south africa'],
    coordinate: { latitude: -30.5595, longitude: 22.9375 },
  },
  {
    keywords: ['nigeria'],
    coordinate: { latitude: 9.082, longitude: 8.6753 },
  },
  {
    keywords: ['brazil'],
    coordinate: { latitude: -14.235, longitude: -51.9253 },
  },
];

const DEFAULT_ROUTE_CONFIG: RouteConfig = {
  originLocation: '',
  originSite: '',
  destinationLocation: '',
  destinationSite: '',
  temperature: '2C - 8C (Cold Chain)',
  serviceLevel: 'Under 72 Hours',
};

const DEFAULT_LANE_STOPS: LaneStop[] = [
  {
    id: 1,
    code: 'BRU-WH',
    name: 'Pharma Hub Brussels',
    location: 'Brussels, Belgium',
    type: 'Ground/Reefer',
    temperature: '2C - 8C',
    complianceStatus: 'GDP Certified',
    riskTag: 'Risk Low',
    riskTone: 'positive',
    leadTime: '4-5 Hours',
    laneLabel: 'Origin Warehouse',
    facility: 'Pfizer',
    summary: 'Validated inventory is staged and sealed for export pickup.',
    planItems: [
      {
        label: 'Road Transportation',
        detail: 'Company: DHL Supply Chain   Mode: 2C - 8C GDP   Certification: GDP Certified',
        status: 'Low',
        tone: 'positive',
      },
    ],
  },
  {
    id: 2,
    code: 'BRU-AIR',
    name: 'Brussels Airport (BRU)',
    location: 'Zaventem, Belgium',
    type: 'Air Hub',
    temperature: 'Cold Room',
    complianceStatus: 'IATA CEIV',
    riskTag: 'Risk Low',
    riskTone: 'positive',
    leadTime: '10-11 Hours',
    laneLabel: 'Transit Hub',
    facility: 'Lufthansa Cargo',
    summary: 'Airport handling is aligned and uplift windows remain inside target.',
    planItems: [
      {
        label: 'Air Freight',
        detail: 'Company: DHL Aviation (Charter)   Mode: Controlled pharma cabin   Certification: GDP + IATA CEIV',
        status: 'Low',
        tone: 'positive',
      },
    ],
  },
  {
    id: 3,
    code: 'JFK-HUB',
    name: 'JFK International Airport',
    location: 'New York, USA',
    type: 'Transit Hub',
    temperature: 'Cold Room',
    complianceStatus: 'IATA CEIV (Expired)',
    riskTag: 'Risk Moderate',
    riskTone: 'warning',
    leadTime: '12 Hours',
    laneLabel: 'Transfer Hub',
    facility: 'UPS Healthcare',
    summary: 'Transfer capacity is available, but customs handoff needs active monitoring.',
    alertNote: 'Severe congestion reported. Expected delay in customs clearance (4-6h).',
    planItems: [
      {
        label: 'Plan B - Via Chicago (ORD)',
        detail: 'Time: 32.5 Hours   Mode: Transit Hub   Certification: IATA CEIV certified',
        status: 'Low Risk',
        tone: 'positive',
      },
      {
        label: 'Plan C - Premium Direct Air Charter',
        detail: 'Time: 14.5 Hours   Mode: Direct Charter   Certification: IATA CEIV certified',
        status: '0.62',
        tone: 'warning',
      },
    ],
  },
  {
    id: 4,
    code: 'LAX-DC',
    name: 'LAX Distribution Center',
    location: 'Los Angeles, USA',
    type: 'Final Mile Van',
    temperature: '2C - 8C',
    complianceStatus: 'FDA Compliant',
    riskTag: 'Risk Low',
    riskTone: 'positive',
    leadTime: 'Receiving Ready',
    laneLabel: 'Destination',
    facility: 'FedEx Logistics',
    summary: 'Destination receiving is prepared for final QA and same-day put-away.',
    planItems: [
      {
        label: 'Plan B - LAX Distribution Center',
        detail: 'Time: Ready   Mode: Final Mile Van   Company: UPS Healthcare',
        status: '0.01',
        tone: 'positive',
      },
      {
        label: 'Plan C - LAX Distribution Center',
        detail: 'Time: Ready   Mode: Final Mile Van   Company: FedEx Logistics',
        status: '0.01',
        tone: 'positive',
      },
    ],
  },
];

const DEFAULT_REPORT_ROWS: ReportRow[] = [
  {
    id: 1,
    name: 'Delayed Resin Shipment',
    owner: 'Raw Material',
    status: 'Under Review',
    variance: 'Critical',
    varianceTone: 'negative',
    updatedOn: '2026-05-19',
    updatedLabel: 'May 19, 2026',
  },
  {
    id: 2,
    name: 'Port Strike Notification',
    owner: 'Transport',
    status: 'Action Required',
    variance: 'High',
    varianceTone: 'warning',
    updatedOn: '2026-05-18',
    updatedLabel: 'May 18, 2026',
  },
  {
    id: 3,
    name: 'Packaging QC Failure',
    owner: 'Manufacturing',
    status: 'Mitigated',
    variance: 'Medium',
    varianceTone: 'warning',
    updatedOn: '2026-05-17',
    updatedLabel: 'May 17, 2026',
  },
  {
    id: 4,
    name: 'Sterilization Chamber Downtime',
    owner: 'Sterilization',
    status: 'Under Review',
    variance: 'High',
    varianceTone: 'warning',
    updatedOn: '2026-05-16',
    updatedLabel: 'May 16, 2026',
  },
];

function cloneLaneStops(stops: LaneStop[]): LaneStop[] {
  return stops.map((stop) => ({
    ...stop,
    planItems: stop.planItems.map((item) => ({ ...item })),
  }));
}

function cloneReports(rows: ReportRow[]): ReportRow[] {
  return rows.map((row) => ({ ...row }));
}

@Component({
  selector: 'app-lane-builder',
  standalone: true,
  imports: [CommonModule, FormsModule],
  templateUrl: './user-list.component.html',
  styleUrls: ['./user-list.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class LaneBuilderComponent {
  private readonly router = inject(Router);
  private readonly route = inject(ActivatedRoute);

  private toastHandle: ReturnType<typeof setTimeout> | undefined;

  readonly workspaceSections: readonly NavItem[] = [
    { key: 'lane-builder', label: 'Lane Builder' },
    { key: 'lane-editor', label: 'Lane Editor' },
    { key: 'all-lanes', label: 'All Lanes' },
    { key: 'analysis', label: 'Analysis' },
    { key: 'lane-overview', label: 'Lane Overview' },
  ];

  readonly authFeatures: readonly AuthFeature[] = [
    {
      title: 'Bank-Grade Security',
      detail: 'Enterprise-grade access controls for sensitive logistics intelligence.',
    },
    {
      title: 'Real-Time Analytics',
      detail: 'Operational signals and risk events stay connected across the network.',
    },
  ];

  readonly certificationBadges = ['GDP', 'IATA CEIV', 'FDA', 'AEO'] as const;
  readonly temperatureOptions = ['2C - 8C (Cold Chain)', '15C - 25C (Ambient)', '-20C Frozen'] as const;
  readonly serviceLevelOptions = ['Under 72 Hours', 'Under 48 Hours', 'Under 24 Hours'] as const;
  readonly transportModeOptions: readonly string[] = ['Air Hub', 'Transit Hub', 'Ground/Reefer', 'Direct Charter', 'Final Mile Van', 'Rail Transport', 'Sea Freight', 'Warehouse Transfer'];
  readonly transportTypeCards: ReadonlyArray<{ id: string; label: string; icon: string; description: string }> = [
    { id: 'Ground/Reefer', label: 'Road / Truck', icon: 'truck', description: 'Cold-chain reefer transport' },
    { id: 'Air Hub', label: 'Air Freight', icon: 'airplane', description: 'IATA certified air cargo' },
    { id: 'Sea Freight', label: 'Sea Freight', icon: 'ship', description: 'Container / break-bulk shipping' },
    { id: 'Rail Transport', label: 'Rail Freight', icon: 'train', description: 'Cross-border rail corridor' },
    { id: 'Final Mile Van', label: 'Last Mile', icon: 'courier', description: 'Last-mile delivery van' },
    { id: 'Transit Hub', label: 'Multimodal', icon: 'warehouse', description: 'Multi-mode transfer hub' },
  ];
  readonly laneRiskOptions = ['Risk Low', 'Risk Moderate', 'Risk High', 'Watch Required'] as const;
  readonly priorityOptions = ['High', 'Normal', 'Low'] as const;
  readonly laneStatusOptions = ['Active', 'Contingency', 'Draft', 'Archived'] as const;
  readonly reportStatusOptions = ['Draft', 'Under Review', 'Action Required', 'Mitigated'] as const;
  readonly varianceOptions = ['Low', 'Medium', 'High', 'Critical'] as const;

  readonly activeSection = signal<SectionKey>('auth');
  readonly authMode = signal<AuthMode>('create');
  readonly activeLaneId = signal<LaneVariantId>('main');
  readonly activeStopId = signal<number | null>(null);
  readonly searchQuery = signal('');
  readonly laneStops = signal<LaneStop[]>(cloneLaneStops(DEFAULT_LANE_STOPS));
  readonly customLanes = signal<LaneVariant[]>([]);
  readonly customGroups = signal<CustomGroup[]>([]);
  readonly builderMode = signal<BuilderMode | null>(null);
  readonly builderTargetGroupId = signal<string | null>(null);
  readonly builderRouteType = signal<string>('Backup Route');
  readonly lanePropertyOverrides = signal<Record<LaneVariantId, { label?: string; priority?: string; laneStatus?: string; summary?: string }>>({});
  readonly customBuiltinStops = signal<Record<LaneVariantId, LaneStop[]>>({});
  readonly reportRows = signal<ReportRow[]>(cloneReports(DEFAULT_REPORT_ROWS));
  readonly worldLandPaths = signal<string[]>([]);
  readonly worldCountryPaths = signal<string[]>([]);
  readonly editingStopId = signal<number | null>(null);
  readonly editingReportId = signal<number | null>(null);
  readonly expandedPlanIds = signal<number[]>([1, 2, 3, 4]);
  readonly reportViewMode = signal<ReportViewMode>('updated');
  readonly analysisRange = signal<AnalysisRange>('30d');
  readonly toast = signal<ToastMessage | null>(null);
  readonly stopFormOpen = signal<boolean>(false);
  readonly reportFormOpen = signal<boolean>(false);
  readonly analysisLaneFilter = signal<LaneVariantId | 'all'>('all');
  readonly laneManagementExpanded = signal(true);

  readonly mapViewBox = signal<MapViewBox>({ x: 0, y: 0, w: 360, h: 220 });
  private mapDragOrigin: { mouseX: number; mouseY: number; vbX: number; vbY: number } | null = null;

  readonly mapViewBoxStr = computed(() => {
    const v = this.mapViewBox();
    return `${v.x.toFixed(2)} ${v.y.toFixed(2)} ${v.w.toFixed(2)} ${v.h.toFixed(2)}`;
  });

  readonly mapLabelSize = computed(() => {
    return ((this.mapViewBox().w / 360) * 3.0).toFixed(2);
  });

  readonly mapMarkerR = computed(() => {
    return ((this.mapViewBox().w / 360) * 2.2).toFixed(2);
  });

  readonly mapHubR = computed(() => {
    return ((this.mapViewBox().w / 360) * 1.1).toFixed(2);
  });

  readonly mapStrokeW = computed(() => {
    return ((this.mapViewBox().w / 360) * 0.9).toFixed(2);
  });

  readonly allMapHubs = computed<MapHub[]>(() =>
    LOGISTICS_LOCATIONS.map(loc => ({
      code: loc.code,
      city: loc.city,
      country: loc.country,
      px: ((loc.lon + 180) / 360) * MAP_VIEWBOX_WIDTH,
      py: ((90 - loc.lat) / 180) * MAP_VIEWBOX_HEIGHT,
      loc,
    }))
  );

  readonly mapVisibleHubs = computed<MapHub[]>(() => {
    const v = this.mapViewBox();
    const pad = v.w * 0.15;
    const routeCodes = new Set(this.routeMapPoints().map(p => p.code));
    const zoom = MAP_VIEWBOX_WIDTH / v.w;
    return this.allMapHubs().filter(hub => {
      const inView = hub.px >= v.x - pad && hub.px <= v.x + v.w + pad &&
                     hub.py >= v.y - pad && hub.py <= v.y + v.h + pad;
      if (!inView) return false;
      if (routeCodes.has(hub.code)) return true;
      return zoom >= 1.8;
    });
  });

  readonly builderMapPoints = computed<LaneMapPoint[]>(() => {
    const points: LaneMapPoint[] = [];
    let id = 9000;
    const origin = this.builderOriginLoc();
    const dest = this.builderDestLoc();
    const cps = this.builderCheckpoints();
    if (origin) points.push({ stopId: id++, code: origin.code, label: origin.city, location: origin.country, x: ((origin.lon + 180) / 360) * MAP_VIEWBOX_WIDTH, y: ((90 - origin.lat) / 180) * MAP_VIEWBOX_HEIGHT, tone: 'positive', kind: 'start', isActive: true });
    cps.forEach(cp => { if (cp.location) { const l = cp.location; points.push({ stopId: id++, code: l.code, label: l.city, location: l.country, x: ((l.lon + 180) / 360) * MAP_VIEWBOX_WIDTH, y: ((90 - l.lat) / 180) * MAP_VIEWBOX_HEIGHT, tone: 'positive', kind: 'waypoint', isActive: false }); } });
    if (dest) points.push({ stopId: id++, code: dest.code, label: dest.city, location: dest.country, x: ((dest.lon + 180) / 360) * MAP_VIEWBOX_WIDTH, y: ((90 - dest.lat) / 180) * MAP_VIEWBOX_HEIGHT, tone: 'positive', kind: 'destination', isActive: false });
    return points;
  });

  readonly builderMapPath = computed(() => this.buildMapPath(this.builderMapPoints()));

  routeConfig: RouteConfig = { ...DEFAULT_ROUTE_CONFIG };
  authForm = {
    name: '',
    email: '',
    password: '',
    remember: false,
  };
  stopDraft: LaneStopDraft = this.createLaneStopDraft();
  reportDraft: ReportDraft = this.createReportDraft();
  laneDraft: LaneDraft = this.createLaneDraft();

  // Lane Editor — editable properties for the selected lane
  editorProps: { label: string; priority: string; laneStatus: string; summary: string } = {
    label: '', priority: 'Normal', laneStatus: 'Active', summary: '',
  };

  // Lane Builder — visual route builder state
  readonly autocompleteKey = signal<string | null>(null);
  readonly originQuery = signal('');
  readonly destQuery = signal('');
  readonly builderOriginLoc = signal<LogisticsLocation | null>(null);
  readonly builderDestLoc = signal<LogisticsLocation | null>(null);
  readonly builderCheckpoints = signal<BuilderCheckpoint[]>([]);
  readonly builderSegments = signal<BuilderSegment[]>([
    { id: 1, carrier: '', transportMode: 'Air Hub', leadTime: '', riskScore: 3, reliability: '', durationHrs: '' },
  ]);

  readonly builderDepartureDate = signal('');
  readonly builderDepartureTime = signal('');
  readonly editorDepartureDate = signal('');
  readonly editorDepartureTime = signal('');

  readonly departureMinDate = computed(() => new Date().toISOString().slice(0, 10));

  readonly builderMinTime = computed(() => {
    if (this.builderDepartureDate() !== this.departureMinDate()) return '00:00';
    const n = new Date();
    return `${n.getHours().toString().padStart(2, '0')}:${n.getMinutes().toString().padStart(2, '0')}`;
  });

  readonly editorMinTime = computed(() => {
    if (this.editorDepartureDate() !== this.departureMinDate()) return '00:00';
    const n = new Date();
    return `${n.getHours().toString().padStart(2, '0')}:${n.getMinutes().toString().padStart(2, '0')}`;
  });

  readonly builderDepartureDisplay = computed(() => {
    const d = this.builderDepartureDate();
    const t = this.builderDepartureTime();
    if (!d || !t) return '';
    return this.formatDateTimeDisplay(new Date(`${d}T${t}`));
  });

  readonly builderArrivalTimes = computed<string[]>(() => {
    const d = this.builderDepartureDate();
    const t = this.builderDepartureTime();
    if (!d || !t) return this.builderSegments().map(() => '');
    const [y, mo, day] = d.split('-').map(Number);
    const [h, m] = t.split(':').map(Number);
    let cur = new Date(y, mo - 1, day, h, m);
    return this.builderSegments().map((seg) => {
      const hrs = this.parseDurationHrs(seg.durationHrs);
      if (hrs === null || hrs <= 0) return '';
      cur = new Date(cur.getTime() + hrs * 3600000);
      return this.formatDateTimeDisplay(cur);
    });
  });

  readonly editorArrivalTimes = computed<string[]>(() => {
    const d = this.editorDepartureDate();
    const t = this.editorDepartureTime();
    const stops = this.activeLaneStops();
    if (!d || !t) return stops.map(() => '');
    const [y, mo, day] = d.split('-').map(Number);
    const [h, m] = t.split(':').map(Number);
    let cur = new Date(y, mo - 1, day, h, m);
    return stops.map((stop, i) => {
      if (i === 0) return this.formatDateTimeDisplay(cur);
      const hrs = this.parseDurationHrs(stop.leadTime);
      if (hrs === null || hrs <= 0) return '';
      cur = new Date(cur.getTime() + hrs * 3600000);
      return this.formatDateTimeDisplay(cur);
    });
  });
  // ── Auto risk engine ────────────────────────────────────────────────────────
  readonly laneRiskProfiles = computed<Map<LaneVariantId, RouteRiskProfile>>(() => {
    const lanes = this.laneVariants();
    // Count backup lanes per group so we can compute backup risk factor
    const groupSizes = new Map<LaneGroupId, number>();
    lanes.forEach(l => {
      if (l.groupId) groupSizes.set(l.groupId, (groupSizes.get(l.groupId) ?? 0) + 1);
    });
    const map = new Map<LaneVariantId, RouteRiskProfile>();
    lanes.forEach(l => {
      const backupCount = l.groupId ? Math.max(0, (groupSizes.get(l.groupId) ?? 1) - 1) : 0;
      map.set(l.id, this.computeRiskProfile(l, backupCount));
    });
    return map;
  });

  readonly activeLaneRiskProfile = computed<RouteRiskProfile | null>(() => {
    const lane = this.analysisActiveLane() ?? this.activeLane();
    return this.laneRiskProfiles().get(lane.id) ?? null;
  });

  readonly autocompleteSuggestions = computed<LogisticsLocation[]>(() => {
    const key = this.autocompleteKey();
    if (!key) return [];
    let query: string;
    if (key === 'origin') {
      query = this.originQuery();
    } else if (key === 'dest') {
      query = this.destQuery();
    } else {
      const idx = parseInt(key.replace('cp-', ''), 10);
      query = this.builderCheckpoints()[idx]?.query ?? '';
    }
    if (query.length < 2) return [];
    return this.getLocationSuggestions(query).slice(0, 8);
  });

  private closeAutocompleteHandle: ReturnType<typeof setTimeout> | undefined;

  readonly currentSectionLabel = computed(() => SECTION_LABELS[this.activeSection()]);
  readonly laneEndpoints = computed(() => ({
    start: this.routeConfig.originLocation.trim() || 'Origin pending',
    destination: this.routeConfig.destinationLocation.trim() || 'Destination pending',
  }));

  readonly laneVariants = computed<LaneVariant[]>(() => this.buildLaneVariants());
  readonly activeLane = computed<LaneVariant>(
    () => this.laneVariants().find((lane) => lane.id === this.activeLaneId()) ?? this.laneVariants()[0],
  );
  readonly activeLaneStops = computed(() => this.activeLane()?.stops ?? []);
  readonly currentShipmentId = computed(() => this.activeLane()?.shipmentId ?? 'PLX-77492-BRU');
  readonly currentLaneDuration = computed(() => this.activeLane()?.duration ?? '~36 Hours');
  readonly customLaneCount = computed(() => this.customLanes().length);

  readonly laneDirectoryMetrics = computed<MetricCard[]>(() => {
    const lanes = this.laneVariants();
    const activeWarnings = lanes.filter((lane) => lane.tone === 'warning' || lane.tone === 'negative').length;

    return [
      {
        label: 'Total Lanes',
        value: `${lanes.length}`,
        detail: 'Primary, contingency, and custom lanes',
        tone: 'positive',
      },
      {
        label: 'Custom Lanes',
        value: `${this.customLaneCount()}`,
        detail: 'Created from lane overview',
        tone: this.customLaneCount() ? 'positive' : 'neutral',
      },
      {
        label: 'Attention Needed',
        value: `${activeWarnings}`,
        detail: 'Lanes with active warning or recovery states',
        tone: activeWarnings ? 'warning' : 'positive',
      },
    ];
  });

  readonly pageMeta = computed<PageMeta>(() => {
    switch (this.activeSection()) {
      case 'lane-builder':
        return {
          eyebrow: 'Lane Management',
          title: 'Lane Builder',
          subtitle: 'Design and configure a new logistics route from scratch — define checkpoints, transport modes, compliance targets, and performance parameters.',
        };
      case 'lane-editor': {
        const editorLane = this.activeLane();
        return {
          eyebrow: 'Lane Management',
          title: 'Lane Editor',
          subtitle: editorLane
            ? `Editing: ${editorLane.title} — modify stops, transport modes, carrier details, and lane properties.`
            : 'Select a lane to edit its stops, transport modes, carrier details, and properties.',
        };
      }
      case 'all-lanes':
        return {
          eyebrow: 'Lane Management',
          title: 'All Lanes',
          subtitle: 'Your complete logistics route directory. Browse, inspect, and manage every active and contingency lane across the network.',
        };
      case 'analysis':
        return {
          eyebrow: 'Analytics & Intelligence',
          title: 'Lane Performance Analytics',
          subtitle: 'Unified risk intelligence, compliance monitoring, cost analysis, and operational performance across the entire network.',
        };
      case 'lane-overview': {
        const group = this.activeGroup();
        const lane = this.activeLane();
        const routeCount = group ? group.alternatives.length + 1 : 1;
        return {
          eyebrow: group ? `${group.group.label} — Route Group` : 'Lane Management',
          title: lane?.title ?? group?.group.label ?? 'Lane Overview',
          subtitle: group
            ? `${group.group.origin} → ${group.group.destination} · ${routeCount} route${routeCount !== 1 ? 's' : ''} in group`
            : (lane?.summary ?? 'Detailed inspection of the selected route — view checkpoints, risk signals, map, and live operational status.'),
        };
      }
      default:
        return {
          eyebrow: 'Portal Access',
          title: 'Secure Risk Assessment for the Modern Enterprise.',
          subtitle: 'Advanced portal for enterprise risk management, data integrity, and compliance monitoring.',
        };
    }
  });

  readonly filteredLaneStops = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) {
      return this.activeLaneStops();
    }

    return this.activeLaneStops().filter((stop) =>
      [
        stop.code,
        stop.name,
        stop.location,
        stop.type,
        stop.complianceStatus,
        stop.facility,
      ]
        .join(' ')
        .toLowerCase()
        .includes(query),
    );
  });

  readonly filteredReportRows = computed(() => {
    const query = this.searchQuery().trim().toLowerCase();
    let rows = this.reportRows();

    if (query) {
      rows = rows.filter((row) =>
        [row.name, row.owner, row.status, row.variance, row.updatedLabel]
          .join(' ')
          .toLowerCase()
          .includes(query),
      );
    }

    switch (this.reportViewMode()) {
      case 'updated':
        return [...rows].sort((left, right) => right.updatedOn.localeCompare(left.updatedOn));
      case 'status':
        return [...rows].sort((left, right) => left.status.localeCompare(right.status));
      case 'owner':
        return [...rows].sort((left, right) => left.owner.localeCompare(right.owner));
      default:
        return rows;
    }
  });

  readonly analysisKpis = computed<MetricCard[]>(() => {
    const reports = this.reportRows();
    const stops = this.activeLaneStops();
    const lanes = this.laneVariants();
    const profile = this.activeLaneRiskProfile();

    const criticalCount = reports.filter((r) => r.varianceTone === 'negative').length;
    const warningCount = reports.filter((r) => r.varianceTone === 'warning').length;
    const mitigatedCount = reports.filter((r) => r.status === 'Mitigated').length;
    // Use auto-calculated health score when a lane is selected; fall back to report-based score
    const riskScore = profile ? profile.healthScore : Math.max(0, 100 - criticalCount * 18 - warningCount * 6);

    const validCerts = stops.filter(
      (s) =>
        !s.complianceStatus.toLowerCase().includes('expired') &&
        !s.complianceStatus.toLowerCase().includes('pending'),
    ).length;
    const complianceRate = stops.length ? Math.round((validCerts / stops.length) * 100) : 100;
    const onTimeRate = Math.max(72, 98 - criticalCount * 8 - warningCount * 3);
    const activeRisks = reports.length - mitigatedCount;
    const rangeLabel =
      this.analysisRange() === '30d' ? 'Last 30 days' : this.analysisRange() === '90d' ? 'Last 90 days' : 'Last 12 months';

    return [
      {
        label: 'Route Health',
        value: `${riskScore}/100`,
        detail: profile
          ? `${profile.riskClass} · Risk ${profile.riskScore.toFixed(1)}/10`
          : criticalCount ? `${criticalCount} critical event${criticalCount > 1 ? 's' : ''}` : 'No critical events',
        tone: riskScore >= 75 ? 'positive' : riskScore >= 60 ? 'warning' : 'negative',
      },
      {
        label: 'Active Risks',
        value: `${activeRisks}`,
        detail: `${mitigatedCount} mitigated · ${reports.length} total`,
        tone: criticalCount > 0 ? 'negative' : warningCount > 0 ? 'warning' : 'positive',
      },
      {
        label: 'Audit Compliance',
        value: `${complianceRate}%`,
        detail: `${validCerts} of ${stops.length} checkpoints certified`,
        tone: complianceRate >= 90 ? 'positive' : complianceRate >= 75 ? 'warning' : 'negative',
      },
      {
        label: 'On-Time Rate',
        value: `${onTimeRate}%`,
        detail: rangeLabel,
        tone: onTimeRate >= 90 ? 'positive' : onTimeRate >= 80 ? 'warning' : 'negative',
      },
      {
        label: 'Active Lanes',
        value: `${lanes.length}`,
        detail: `${this.customLaneCount()} custom · ${lanes.length - this.customLaneCount()} system`,
        tone: 'positive',
      },
    ];
  });

  readonly lanePerformanceRows = computed<LanePerformanceRow[]>(() => {
    const onTimeMap: Record<string, string> = {
      'main':    '94%',
      'lane-2':  '97%',
      'lane-3':  '96%',
      'lane-4':  '91%',
      'lane-5':  '95%',
      'lane-6':  '88%',
      'lane-7':  '93%',
      'lane-8':  '96%',
      'lane-9':  '98%',
      'lane-10': '97%',
      'lane-11': '89%',
      'lane-12': '91%',
      'lane-13': '97%',
      'lane-14': '95%',
      'lane-15': '87%',
      'lane-16': '92%',
      'lane-17': '94%',
    };

    return this.laneVariants().map((lane) => ({
      laneId: lane.id,
      label: lane.label,
      title: lane.title,
      score: lane.score,
      duration: lane.duration,
      stops: lane.stops.length,
      riskLevel: lane.tone === 'positive' ? 'Low' : lane.tone === 'warning' ? 'Moderate' : 'High',
      tone: lane.tone,
      onTimeRate: onTimeMap[lane.id] ?? '92%',
    }));
  });

  readonly healthChartBars = computed<BarChartEntry[]>(() => {
    const profiles = this.laneRiskProfiles();
    return this.laneVariants().map((lane) => {
      const profile = profiles.get(lane.id);
      const health = profile?.healthScore ?? (parseFloat(lane.score) || 90);
      const tone: RiskTone = health >= 75 ? 'positive' : health >= 60 ? 'warning' : 'negative';
      return {
        label: lane.label,
        value: health,
        maxValue: 100,
        tone,
        detail: `${health}/100 · ${profile?.riskClass ?? ''}`,
      };
    });
  });

  readonly statusBreakdownItems = computed<StatusBreakdownItem[]>(() => {
    const reports = this.reportRows();
    if (!reports.length) {
      return [{ label: 'No events recorded', count: 0, percentage: 100, tone: 'neutral' }];
    }

    const groups: Array<{ label: string; status: string; tone: RiskTone }> = [
      { label: 'Mitigated', status: 'Mitigated', tone: 'positive' },
      { label: 'Under Review', status: 'Under Review', tone: 'warning' },
      { label: 'Action Required', status: 'Action Required', tone: 'negative' },
      { label: 'Draft', status: 'Draft', tone: 'neutral' },
    ];

    return groups
      .map((group) => ({
        label: group.label,
        count: reports.filter((r) => r.status === group.status).length,
        percentage: Math.round((reports.filter((r) => r.status === group.status).length / reports.length) * 100),
        tone: group.tone,
      }))
      .filter((item) => item.count > 0);
  });

  readonly analysisAlerts = computed<AnalysisAlert[]>(() => {
    const laneAlerts = this.activeLaneStops()
      .filter((stop) => stop.riskTone !== 'positive')
      .map(
        (stop): AnalysisAlert => ({
          title: `${stop.name} requires attention`,
          detail: stop.alertNote ?? `${stop.complianceStatus} | ${stop.leadTime}`,
          priority: stop.riskTone === 'negative' ? 'high' : 'medium',
        }),
      );

    if (laneAlerts.length) {
      return laneAlerts;
    }

    return [
      {
        title: 'No active lane alerts',
        detail: 'All route checkpoints are currently operating inside target thresholds.',
        priority: 'low',
      },
    ];
  });

  readonly analysisChartLabels = computed(() => {
    if (this.analysisRange() === '30d') {
      return ['Week 1', 'Week 2', 'Week 3', 'Week 4'];
    }
    if (this.analysisRange() === '90d') {
      return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun'];
    }
    return ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  });

  readonly analysisChartPath = computed(() => {
    if (this.analysisRange() === '30d') {
      return this.buildChartPath([16, 17, 28, 27]);
    }
    if (this.analysisRange() === '90d') {
      return this.buildChartPath([12, 20, 18, 31, 16, 27]);
    }
    return this.buildChartPath([22, 18, 24, 19, 28, 21, 31, 27, 23, 18, 15, 20]);
  });

  readonly analysisChartAreaPath = computed(() => {
    if (this.analysisRange() === '30d') {
      return this.buildAreaPath([16, 17, 28, 27]);
    }
    if (this.analysisRange() === '90d') {
      return this.buildAreaPath([12, 20, 18, 31, 16, 27]);
    }
    return this.buildAreaPath([22, 18, 24, 19, 28, 21, 31, 27, 23, 18, 15, 20]);
  });

  readonly scheduleEntries = computed(() => this.buildScheduleEntries(this.activeLaneStops()));

  readonly laneAlternatives = computed<AlternativeRoute[]>(() =>
    this.laneVariants()
      .filter((lane) => lane.id !== this.activeLaneId())
      .slice(0, 3)
      .map((lane) => ({
        laneId: lane.id,
        title: lane.title,
        detail: lane.summary,
        duration: lane.duration,
        score: lane.score,
        tone: lane.tone,
        actionLabel: 'Load lane',
      })),
  );

  readonly highlightedOverviewStopId = computed(() => {
    const selected = this.activeStopId();
    if (selected !== null && this.activeLaneStops().some((stop) => stop.id === selected)) {
      return selected;
    }

    const warningStop = this.activeLaneStops().find((stop) => stop.riskTone !== 'positive');
    return warningStop?.id ?? this.activeLaneStops()[0]?.id ?? null;
  });

  readonly selectedStop = computed(
    () => this.activeLaneStops().find((stop) => stop.id === this.highlightedOverviewStopId()) ?? null,
  );
  readonly selectedStopPlanItems = computed(() => this.selectedStop()?.planItems ?? []);

  readonly routeMapPoints = computed<LaneMapPoint[]>(() => {
    const stops = this.activeLaneStops();
    const highlightedId = this.highlightedOverviewStopId();
    return stops.map((stop, index) => {
      const coordinates = this.resolveMapCoordinates(stop, index, stops.length);
      return {
        stopId: stop.id,
        code: stop.code,
        label: stop.name,
        location: stop.location,
        x: coordinates.x,
        y: coordinates.y,
        tone: stop.riskTone,
        kind: index === 0 ? 'start' : index === stops.length - 1 ? 'destination' : 'waypoint',
        isActive: stop.id === highlightedId,
      };
    });
  });
  readonly routeMapPath = computed(() => this.buildMapPath(this.routeMapPoints()));

  readonly currentLaneRiskLabel = computed(() => {
    const highlighted = this.activeLaneStops().find((stop) => stop.id === this.highlightedOverviewStopId());
    return highlighted?.riskTag ?? 'Risk Low';
  });

  readonly isLaneSection = computed(() => {
    const s = this.activeSection();
    return s === 'lane-builder' || s === 'lane-editor' || s === 'all-lanes' || s === 'lane-overview';
  });

  readonly laneGroupsWithRoutes = computed<LaneGroupEntry[]>(() => {
    const variants = this.laneVariants();
    const variantMap = new Map(variants.map((v) => [v.id, v]));
    const customLanes = this.customLanes();

    return DEFAULT_LANE_GROUPS.map((group): LaneGroupEntry => {
      const primary = variantMap.get(group.primaryRouteId) ?? variants[0];
      const builtInAlts = group.alternativeRouteIds
        .map((id) => variantMap.get(id))
        .filter((v): v is LaneVariant => v !== undefined);
      // Custom lanes added to this built-in group
      const customAlts = customLanes.filter(l => l.groupId === group.id);
      const alternatives = [...builtInAlts, ...customAlts];

      const groupStatus: GroupStatus =
        primary.tone === 'positive' ? 'healthy' : primary.tone === 'negative' ? 'disrupted' : 'warning';

      const recommended =
        groupStatus !== 'healthy' ? (alternatives.find((a) => a.tone === 'positive') ?? alternatives[0] ?? null) : null;

      const issueText =
        groupStatus !== 'healthy'
          ? (primary.stops.find((s) => s.riskTone !== 'positive')?.alertNote ??
              (groupStatus === 'disrupted'
                ? 'Primary route has a critical disruption.'
                : 'Primary route is experiencing delays.'))
          : null;

      return { group, primary, alternatives, groupStatus, recommended, issueText };
    });
  });

  readonly customLaneAsGroups = computed<LaneGroupEntry[]>(() => {
    const entries: LaneGroupEntry[] = [];
    const customLanes = this.customLanes();

    // Custom groups created via "Create New Lane Group"
    this.customGroups().forEach(cg => {
      const groupLanes = customLanes.filter(l => l.groupId === cg.id);
      if (!groupLanes.length) return;
      const [primary, ...alternatives] = groupLanes;
      const groupStatus: GroupStatus =
        primary.tone === 'positive' ? 'healthy' : primary.tone === 'negative' ? 'disrupted' : 'warning';
      const pseudoGroup: LaneGroup = {
        id: cg.id,
        label: cg.label,
        description: `${cg.origin} → ${cg.destination}`,
        primaryRouteId: primary.id,
        alternativeRouteIds: alternatives.map(a => a.id),
        origin: cg.origin,
        destination: cg.destination,
        tags: ['Custom'],
      };
      entries.push({
        group: pseudoGroup,
        primary,
        alternatives,
        groupStatus,
        recommended: groupStatus !== 'healthy' ? (alternatives.find(a => a.tone === 'positive') ?? null) : null,
        issueText: groupStatus !== 'healthy' ? 'Custom lane requires attention.' : null,
      });
    });

    // Standalone custom lanes (no groupId, or groupId pointing to a built-in group handled elsewhere)
    customLanes.filter(l => !l.groupId).forEach(lane => {
      const groupStatus: GroupStatus =
        lane.tone === 'positive' ? 'healthy' : lane.tone === 'negative' ? 'disrupted' : 'warning';
      const pseudoGroup: LaneGroup = {
        id: `custom-group-${lane.id}`,
        label: lane.label,
        description: lane.summary,
        primaryRouteId: lane.id,
        alternativeRouteIds: [],
        origin: lane.stops[0]?.location ?? 'Origin',
        destination: lane.stops[lane.stops.length - 1]?.location ?? 'Destination',
        tags: ['Custom'],
      };
      entries.push({
        group: pseudoGroup,
        primary: lane,
        alternatives: [],
        groupStatus,
        recommended: null,
        issueText: groupStatus !== 'healthy' ? 'Custom lane requires attention.' : null,
      });
    });

    return entries;
  });

  // All groups available in the "add route to existing lane" picker
  readonly allSelectableGroups = computed<{ id: string; label: string; origin: string; destination: string; routeCount: number }[]>(() => {
    const customLanes = this.customLanes();

    // Built-in groups — count primary + built-in alts + any custom lanes assigned to them
    const builtIn = DEFAULT_LANE_GROUPS.map(g => {
      const customAlts = customLanes.filter(l => l.groupId === g.id).length;
      return {
        id: g.id,
        label: g.label,
        origin: g.origin,
        destination: g.destination,
        routeCount: 1 + g.alternativeRouteIds.length + customAlts,
      };
    });

    // Custom groups (created via "Create New Lane Group")
    const customGroupItems = this.customGroups().map(cg => ({
      id: cg.id,
      label: cg.label,
      origin: cg.origin,
      destination: cg.destination,
      routeCount: customLanes.filter(l => l.groupId === cg.id).length,
    }));

    // Standalone custom lanes (no groupId) — each is its own single-route group
    const standalone = customLanes
      .filter(l => !l.groupId)
      .map(l => ({
        id: `custom-group-${l.id}`,
        label: l.label,
        origin: l.stops[0]?.location ?? 'Origin',
        destination: l.stops[l.stops.length - 1]?.location ?? 'Destination',
        routeCount: 1,
      }));

    return [...builtIn, ...customGroupItems, ...standalone];
  });

  readonly effectiveGroupId = computed<LaneGroupId>(() => {
    const laneId = this.activeLaneId();
    const builtInGroup = DEFAULT_LANE_GROUPS.find(
      (g) => g.primaryRouteId === laneId || g.alternativeRouteIds.includes(laneId),
    );
    if (builtInGroup) return builtInGroup.id;
    const customLane = this.customLanes().find((l) => l.id === laneId);
    // Custom lane that belongs to a custom group or built-in group
    if (customLane?.groupId) return customLane.groupId;
    if (customLane) return `custom-group-${customLane.id}`;
    return DEFAULT_LANE_GROUPS[0]?.id ?? '';
  });

  readonly activeGroup = computed<LaneGroupEntry | null>(() => {
    const groupId = this.effectiveGroupId();
    const allGroups = [...this.laneGroupsWithRoutes(), ...this.customLaneAsGroups()];
    return allGroups.find((entry) => entry.group.id === groupId) ?? null;
  });

  readonly analysisActiveLane = computed<LaneVariant | null>(() => {
    const filter = this.analysisLaneFilter();
    if (filter === 'all') return null;
    return this.laneVariants().find((l) => l.id === filter) ?? null;
  });

  readonly laneHealthScore = computed<number>(() => {
    const lane = this.analysisActiveLane() ?? this.activeLane();
    return this.laneRiskProfiles().get(lane.id)?.healthScore ?? 80;
  });

  readonly transportFlowLegs = computed<TransportLeg[]>(() => {
    const stops = this.activeLaneStops();
    return stops.slice(0, -1).map((stop) => ({
      carrier: this.getTransportCarrierFromStop(stop),
      mode: this.getTransportModeLabel(stop.type),
      iconType: this.getTransportModeIconType(stop.type),
      estimatedTime: stop.leadTime,
      riskScore: this.deriveLegRiskScore(stop),
      riskLabel: stop.riskTone === 'negative' ? 'High' : stop.riskTone === 'warning' ? 'Moderate' : 'Low',
      reliability: this.deriveLegReliability(stop),
      riskTone: stop.riskTone,
    }));
  });

  readonly scoreVsRiskPoints = computed<ScatterPoint[]>(() => {
    const profiles = this.laneRiskProfiles();
    return this.laneVariants().map((lane) => {
      const profile = profiles.get(lane.id);
      const score = Math.min(100, Math.max(60, parseFloat(lane.score) || 90));
      const risk = profile?.riskScore ?? this.getLaneRiskScoreNum(lane);
      return {
        id: lane.id,
        label: lane.label,
        scoreNum: score,
        riskNum: risk,
        tone: profile?.tone ?? lane.tone,
        xPct: Math.min(92, Math.max(5, ((score - 60) / 40) * 100)),
        yPct: Math.min(92, Math.max(5, ((risk - 1) / 9) * 100)),
      };
    });
  });

  readonly primaryVsBackupData = computed<ComparisonBar[]>(() => {
    const group = this.activeGroup();
    if (!group || !group.alternatives.length) return [];
    const primary = group.primary;
    const backup = group.alternatives[0];
    const primaryRisk = this.getLaneRiskScoreNum(primary);
    const backupRisk = this.getLaneRiskScoreNum(backup);
    const primaryOnTime = parseFloat(this.getOnTimeForRoute(primary.id)) || 94;
    const backupOnTime = parseFloat(this.getOnTimeForRoute(backup.id)) || 94;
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
    const base = lane ? this.getLaneRiskScoreNum(lane) : 5.2;
    if (this.analysisRange() === '30d') {
      return [Math.max(1, base - 1.8), Math.max(1, base - 0.9), Math.min(10, base + 1.1), base];
    }
    if (this.analysisRange() === '90d') {
      return [Math.max(1, base - 2.2), Math.max(1, base - 0.4), Math.min(10, base + 0.7), Math.min(10, base + 2.1), base, Math.max(1, base - 0.5)];
    }
    return [5.2, 4.3, 5.7, 4.5, Math.min(10, base + 1.5), 5.0, Math.min(10, base + 2.2), Math.min(10, base + 1.2), 5.5, 4.3, Math.max(1, base - 1.2), 4.8];
  });

  readonly riskChartPath = computed(() => this.buildFixedScalePath(this.riskTrendValues(), 1, 10));
  readonly riskAreaChartPath = computed(() => this.buildFixedScaleAreaPath(this.riskTrendValues(), 1, 10));

  constructor() {
    this.loadStoredState();
    this.syncSectionFromRoute();
    void this.loadMapGeometry();

    this.router.events
      .pipe(
        filter((event): event is NavigationEnd => event instanceof NavigationEnd),
        takeUntilDestroyed(),
      )
      .subscribe(() => this.syncSectionFromRoute());
  }

  navigateToSection(section: Exclude<SectionKey, 'auth'>): void {
    if (section === 'lane-builder' || section === 'lane-editor' || section === 'all-lanes' || section === 'lane-overview') {
      this.laneManagementExpanded.set(true);
    }
    if (section === 'lane-builder') {
      this.resetBuilderToModeSelect();
    }
    if (section === 'lane-editor') {
      this.loadEditorProps();
    }
    void this.router.navigate([section]);
  }

  selectLaneForEditing(laneId: LaneVariantId): void {
    this.activeLaneId.set(laneId);
    this.activeStopId.set(null);
    this.loadEditorProps();
    this.persistState();
  }

  openLaneEditor(laneId: LaneVariantId): void {
    this.setActiveLane(laneId);
    this.loadEditorProps();
    void this.router.navigate(['lane-editor']);
  }

  saveEditorProps(): void {
    const laneId = this.activeLaneId();
    const isCustom = this.customLanes().some((l) => l.id === laneId);
    if (isCustom) {
      this.customLanes.update((lanes) =>
        lanes.map((l) =>
          l.id !== laneId
            ? l
            : {
                ...l,
                label: this.editorProps.label.trim() || l.label,
                priority: this.editorProps.priority,
                laneStatus: this.editorProps.laneStatus,
                summary: this.editorProps.summary.trim() || l.summary,
              },
        ),
      );
    } else {
      this.lanePropertyOverrides.update((overrides) => ({
        ...overrides,
        [laneId]: {
          ...(overrides[laneId] ?? {}),
          label: this.editorProps.label.trim() || undefined,
          priority: this.editorProps.priority,
          laneStatus: this.editorProps.laneStatus,
          summary: this.editorProps.summary.trim() || undefined,
        },
      }));
    }
    this.persistState();
    this.showToast('Lane properties saved.', 'success');
  }

  loadEditorProps(): void {
    const lane = this.activeLane();
    if (lane) {
      this.editorProps = {
        label: lane.label,
        priority: lane.priority ?? 'Normal',
        laneStatus: lane.laneStatus ?? 'Active',
        summary: lane.summary,
      };
    }
  }

  isEditorLaneCustom(): boolean {
    return this.customLanes().some((l) => l.id === this.activeLaneId());
  }

  toggleLaneManagement(): void {
    this.laneManagementExpanded.update((v) => !v);
  }

  setSearchQuery(value: string): void {
    this.searchQuery.set(value);
  }

  setActiveLane(laneId: LaneVariantId): void {
    this.activeLaneId.set(laneId);
    this.activeStopId.set(null);
    this.persistState();
    setTimeout(() => this.fitMapToRoute(), 30);
  }

  activateAlternative(laneId: LaneVariantId): void {
    this.setActiveLane(laneId);
    this.showToast(`Loaded ${this.laneVariants().find((lane) => lane.id === laneId)?.label ?? 'lane'} view.`, 'info');
  }

  selectStop(stopId: number): void {
    this.activeStopId.set(stopId);
  }

  openLaneOverview(laneId: LaneVariantId): void {
    this.setActiveLane(laneId);
    void this.router.navigate(['lane-overview']);
  }

  createLane(): void {
    const draft = this.laneDraft;
    const originLoc = this.builderOriginLoc();
    const destLoc = this.builderDestLoc();
    const originCity = (originLoc?.city ?? this.originQuery()).trim();
    const destCity = (destLoc?.city ?? this.destQuery()).trim();

    if (!draft.label.trim()) {
      this.showToast('Lane label is required.', 'warning');
      return;
    }
    if (!originCity) {
      this.showToast('Origin location is required.', 'warning');
      return;
    }
    if (!destCity) {
      this.showToast('Destination location is required.', 'warning');
      return;
    }

    const originLabel = originLoc ? `${originLoc.city}, ${originLoc.country}` : originCity;
    const destLabel = destLoc ? `${destLoc.city}, ${destLoc.country}` : destCity;
    const originCode = originLoc?.code ?? this.buildLocationCode(originLabel, 'ORG');
    const destCode = destLoc?.code ?? this.buildLocationCode(destLabel, 'DST');

    const checkpoints = this.builderCheckpoints();
    const segments = this.builderSegments();
    const laneId = `custom-${Date.now()}`;
    const viaTone = this.inferRiskTone(draft.riskTag);
    const baseSeed = this.nextStopSeed(0);

    const stops: LaneStop[] = [];

    // Origin stop
    const seg0 = segments[0];
    stops.push(
      this.createScenarioStop(baseSeed + 1, {
        code: originCode,
        name: this.routeConfig.originSite.trim() || originCity,
        location: originLabel,
        type: seg0?.transportMode ?? 'Ground/Reefer',
        temperature: this.routeConfig.temperature,
        complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: seg0?.leadTime || 'TBD',
        laneLabel: 'Origin / Manufacturer',
        facility: seg0?.carrier || 'TBD',
        summary: `Origin facility at ${originLabel}.`,
        planItems: [{ label: 'Primary transport', detail: `Company: ${seg0?.carrier || 'TBD'}   Mode: ${seg0?.transportMode || 'Ground/Reefer'}`, status: 'Low', tone: 'positive' }],
      }),
    );

    // Checkpoint stops
    checkpoints.forEach((cp, idx) => {
      const cpLoc = cp.location;
      const cpCity = (cpLoc?.city ?? cp.query).trim();
      const cpLabel = cpLoc ? `${cpLoc.city}, ${cpLoc.country}` : cpCity;
      const cpCode = cpLoc?.code ?? `CP${idx + 1}`;
      const cpSeg = segments[idx + 1];
      stops.push(
        this.createScenarioStop(baseSeed + idx + 2, {
          code: cpCode,
          name: cpCity || `Checkpoint ${idx + 1}`,
          location: cpLabel || `Checkpoint ${idx + 1}`,
          type: cpSeg?.transportMode ?? 'Transit Hub',
          temperature: cp.temperature || this.routeConfig.temperature,
          complianceStatus: cp.certification || 'Pending Review',
          riskTag: draft.riskTag || 'Risk Low',
          riskTone: viaTone,
          leadTime: cpSeg?.leadTime || 'TBD',
          laneLabel: 'Checkpoint',
          facility: cpSeg?.carrier || 'TBD',
          summary: `Checkpoint at ${cpLabel || `position ${idx + 1}`}.`,
          planItems: [{ label: 'Transit handling', detail: `Company: ${cpSeg?.carrier || 'TBD'}   Mode: ${cpSeg?.transportMode || 'Transit Hub'}`, status: viaTone === 'positive' ? 'Low' : 'Moderate', tone: viaTone }],
        }),
      );
    });

    // Destination stop
    const lastSeg = segments[segments.length - 1];
    stops.push(
      this.createScenarioStop(baseSeed + checkpoints.length + 2, {
        code: destCode,
        name: this.routeConfig.destinationSite.trim() || destCity,
        location: destLabel,
        type: 'Final Mile Van',
        temperature: this.routeConfig.temperature,
        complianceStatus: 'Pending Review',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: lastSeg?.leadTime || 'Ready',
        laneLabel: 'Customer / Destination',
        facility: lastSeg?.carrier || 'TBD',
        summary: `Destination facility at ${destLabel}.`,
        planItems: [{ label: 'Final delivery', detail: `Company: ${lastSeg?.carrier || 'TBD'}   Mode: ${lastSeg?.transportMode || 'Final Mile Van'}`, status: 'Ready', tone: 'positive' }],
      }),
    );

    const allCodes = [originCode, ...checkpoints.map((cp, i) => cp.location?.code ?? `CP${i + 1}`), destCode];

    // Determine groupId for this lane
    const mode = this.builderMode();
    let assignedGroupId: string | undefined;
    if (mode === 'add-to-group') {
      const targetId = this.builderTargetGroupId();
      if (targetId) {
        assignedGroupId = targetId;
        // If targeting a standalone custom lane's pseudo-group, promote it to a real CustomGroup
        // so that both the original lane and this new lane share a proper group entry
        if (targetId.startsWith('custom-group-')) {
          const originalLaneId = targetId.slice('custom-group-'.length);
          const groupAlreadyExists = this.customGroups().some(g => g.id === targetId);
          if (!groupAlreadyExists) {
            const originalLane = this.customLanes().find(l => l.id === originalLaneId);
            if (originalLane) {
              const promoted: CustomGroup = {
                id: targetId,
                label: originalLane.label,
                origin: originalLane.stops[0]?.location ?? 'Origin',
                destination: originalLane.stops[originalLane.stops.length - 1]?.location ?? 'Destination',
              };
              this.customGroups.update(groups => [...groups, promoted]);
              // Give the original standalone lane its groupId
              this.customLanes.update(lanes =>
                lanes.map(l => l.id === originalLaneId ? { ...l, groupId: targetId } : l),
              );
            }
          }
        }
      }
    } else if (mode === 'new-group') {
      // Create a new custom group and assign this lane as primary
      const newGroupId = `cg-${Date.now()}`;
      const newGroup: CustomGroup = {
        id: newGroupId,
        label: draft.label.trim() || `${originCity} → ${destCity}`,
        origin: originLabel,
        destination: destLabel,
      };
      this.customGroups.update(groups => [...groups, newGroup]);
      assignedGroupId = newGroupId;
    }

    const customLane: LaneVariant = {
      id: laneId,
      label: draft.label.trim(),
      title: allCodes.join(' → '),
      shipmentId: draft.shipmentId.trim() || `PLX-${String(Date.now()).slice(-6)}`,
      score: draft.score.trim() || '92%',
      duration: draft.duration.trim() || 'TBD',
      tone: viaTone,
      summary: draft.summary.trim() || `Custom lane from ${originLabel} to ${destLabel}.`,
      isCustom: true,
      priority: draft.priority || 'Normal',
      laneStatus: draft.laneStatus || 'Active',
      groupId: assignedGroupId,
      stops,
    };

    this.customLanes.update((lanes) => [...lanes, customLane]);
    this.laneDraft = this.createLaneDraft();
    // Reset builder state
    this.builderCheckpoints.set([]);
    this.builderSegments.set([{ id: 1, carrier: '', transportMode: 'Air Hub', leadTime: '', riskScore: 3, reliability: '', durationHrs: '' }]);
    this.builderOriginLoc.set(null);
    this.builderDestLoc.set(null);
    this.originQuery.set('');
    this.destQuery.set('');
    this.autocompleteKey.set(null);
    this.routeConfig.originLocation = '';
    this.routeConfig.destinationLocation = '';
    this.resetBuilderToModeSelect();

    this.setActiveLane(customLane.id);
    this.persistState();
    this.showToast(`Created ${customLane.label}.`, 'success');
    void this.router.navigate(['lane-editor']);
  }

  deleteCustomLane(laneId: LaneVariantId): void {
    this.customLanes.update((lanes) => lanes.filter((lane) => lane.id !== laneId));
    if (this.activeLaneId() === laneId) {
      this.activeLaneId.set('main');
    }
    this.persistState();
    this.showToast('Lane removed.', 'warning');
  }

  setAuthMode(mode: AuthMode): void {
    this.authMode.set(mode);
  }

  toggleAuthMode(): void {
    this.authMode.update((mode) => (mode === 'create' ? 'login' : 'create'));
  }

  enterPortal(): void {
    const email = this.authForm.email.trim();
    const password = this.authForm.password.trim();
    const requiresName = this.authMode() === 'create';

    if (!email || !password || (requiresName && !this.authForm.name.trim())) {
      this.showToast('Complete all required portal credentials before continuing.', 'warning');
      return;
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      this.showToast('Please enter a valid email address.', 'warning');
      return;
    }

    if (password.length < 6) {
      this.showToast('Password must be at least 6 characters.', 'warning');
      return;
    }

    this.persistPortalSession();
    this.showToast(this.authMode() === 'create' ? 'Account provisioned.' : 'Welcome back.', 'success');
    void this.router.navigate(['lane-builder']);
  }

  logout(): void {
    this.clearPortalSession();
    this.showToast('Portal session closed.', 'info');
    void this.router.navigate(['auth']);
  }

  generateRoute(): void {
    const origin = this.routeConfig.originLocation.trim();
    const destination = this.routeConfig.destinationLocation.trim();

    if (!origin || !destination) {
      this.showToast('Origin and destination are required before generating a route.', 'warning');
      return;
    }

    const updatedStops = cloneLaneStops(this.laneStops());
    if (updatedStops.length) {
      updatedStops[0] = {
        ...updatedStops[0],
        location: origin,
        facility: this.routeConfig.originSite.trim() || updatedStops[0].facility,
        temperature: this.routeConfig.temperature,
        summary: `Origin planning updated for ${origin}.`,
      };

      const lastIndex = updatedStops.length - 1;
      updatedStops[lastIndex] = {
        ...updatedStops[lastIndex],
        location: destination,
        facility: this.routeConfig.destinationSite.trim() || updatedStops[lastIndex].facility,
        temperature: this.routeConfig.temperature,
        summary: `Destination handling aligned to ${destination}.`,
      };
    }

    this.laneStops.set(updatedStops);
    this.activeLaneId.set('main');
    this.activeStopId.set(updatedStops[0]?.id ?? null);
    this.persistState();
    this.showToast(`Route generated from ${origin} to ${destination}.`, 'success');
  }

  openSupplyChainMap(): void {
    if (this.activeSection() === 'lane-builder') {
      this.showToast('Lane Builder creates new lanes — use Lane Overview to view the map.', 'info');
      return;
    }

    if (this.activeSection() === 'lane-editor') {
      this.scrollToMapSection('lane-editor-map-section');
      this.showToast('Jumped to the live route map.', 'info');
      return;
    }

    if (this.activeSection() === 'lane-overview') {
      this.scrollToMapSection('lane-overview-map-section');
      this.showToast('Jumped to the live route map.', 'info');
      return;
    }

    void this.router.navigate(['lane-overview']).then(() => {
      this.deferMapFocus('lane-overview-map-section');
    });
    this.showToast('Opened the supply chain map view.', 'info');
  }

  // ── Lane Builder autocomplete ──────────────────────────────────────────────

  openAutocomplete(key: string): void {
    this.autocompleteKey.set(key);
  }

  closeAutocompleteDelayed(): void {
    clearTimeout(this.closeAutocompleteHandle);
    this.closeAutocompleteHandle = setTimeout(() => {
      this.autocompleteKey.set(null);
    }, 200);
  }

  selectBuilderMode(mode: BuilderMode): void {
    this.builderMode.set(mode);
    if (mode === 'add-to-group') {
      const firstGroup = this.allSelectableGroups()[0];
      if (firstGroup) this.prefillFromGroup(firstGroup.id);
    }
  }

  resetBuilderToModeSelect(): void {
    this.builderMode.set(null);
    this.builderTargetGroupId.set(null);
    this.builderRouteType.set('Backup Route');
  }

  setBuilderTargetGroup(groupId: string): void {
    this.builderTargetGroupId.set(groupId);
    this.prefillFromGroup(groupId);
  }

  selectBuilderRouteType(routeType: string): void {
    this.builderRouteType.set(routeType);
    this.laneDraft.label = routeType;
  }

  getTargetGroupLabel(): string {
    const id = this.builderTargetGroupId();
    if (!id) return '';
    const g = this.allSelectableGroups().find(g => g.id === id);
    if (!g) return '';
    return `${g.origin} → ${g.destination}`;
  }

  private prefillFromGroup(groupId: string): void {
    this.builderTargetGroupId.set(groupId);
    const group = this.allSelectableGroups().find(g => g.id === groupId);
    if (!group) return;
    const originLoc = LOGISTICS_LOCATIONS.find(l => group.origin.toLowerCase().includes(l.city.toLowerCase()));
    const destLoc = LOGISTICS_LOCATIONS.find(l => group.destination.toLowerCase().includes(l.city.toLowerCase()));
    if (originLoc) {
      this.originQuery.set(originLoc.city);
      this.builderOriginLoc.set(originLoc);
      this.routeConfig.originLocation = `${originLoc.city}, ${originLoc.country}`;
    } else {
      this.originQuery.set(group.origin);
    }
    if (destLoc) {
      this.destQuery.set(destLoc.city);
      this.builderDestLoc.set(destLoc);
      this.routeConfig.destinationLocation = `${destLoc.city}, ${destLoc.country}`;
    } else {
      this.destQuery.set(group.destination);
    }
  }

  setOriginQuery(value: string): void {
    this.originQuery.set(value);
    this.builderOriginLoc.set(null);
    this.autocompleteKey.set(value.length >= 2 ? 'origin' : null);
  }

  setDestQuery(value: string): void {
    this.destQuery.set(value);
    this.builderDestLoc.set(null);
    this.autocompleteKey.set(value.length >= 2 ? 'dest' : null);
  }

  setCheckpointQuery(idx: number, value: string): void {
    this.builderCheckpoints.update((cps) => {
      const updated = [...cps];
      updated[idx] = { ...updated[idx], query: value, location: null };
      return updated;
    });
    this.autocompleteKey.set(value.length >= 2 ? `cp-${idx}` : null);
  }

  selectOriginLoc(loc: LogisticsLocation): void {
    clearTimeout(this.closeAutocompleteHandle);
    this.builderOriginLoc.set(loc);
    this.originQuery.set(loc.city);
    this.routeConfig.originLocation = `${loc.city}, ${loc.country}`;
    this.autocompleteKey.set(null);
    setTimeout(() => this.fitMapToBuilderRoute(), 30);
  }

  selectDestLoc(loc: LogisticsLocation): void {
    clearTimeout(this.closeAutocompleteHandle);
    this.builderDestLoc.set(loc);
    this.destQuery.set(loc.city);
    this.routeConfig.destinationLocation = `${loc.city}, ${loc.country}`;
    this.autocompleteKey.set(null);
    setTimeout(() => this.fitMapToBuilderRoute(), 30);
  }

  selectCheckpointLoc(idx: number, loc: LogisticsLocation): void {
    clearTimeout(this.closeAutocompleteHandle);
    this.builderCheckpoints.update((cps) => {
      const updated = [...cps];
      updated[idx] = { ...updated[idx], query: loc.city, location: loc };
      return updated;
    });
    this.autocompleteKey.set(null);
    setTimeout(() => this.fitMapToBuilderRoute(), 30);
  }

  addBuilderCheckpoint(): void {
    this.builderCheckpoints.update((cps) => [
      ...cps,
      { id: Date.now(), query: '', location: null, temperature: '2C - 8C (Cold Chain)', certification: '' },
    ]);
    this.builderSegments.update((segs) => [
      ...segs,
      { id: Date.now() + 1, carrier: '', transportMode: 'Air Hub', leadTime: '', riskScore: 3, reliability: '', durationHrs: '' },
    ]);
  }

  removeBuilderCheckpoint(idx: number): void {
    this.builderCheckpoints.update((cps) => cps.filter((_, i) => i !== idx));
    this.builderSegments.update((segs) => segs.filter((_, i) => i !== idx));
    setTimeout(() => this.fitMapToBuilderRoute(), 30);
  }

  updateSegmentMode(idx: number, modeId: string): void {
    this.builderSegments.update((segs) => {
      const updated = [...segs];
      updated[idx] = { ...updated[idx], transportMode: modeId };
      return updated;
    });
  }

  updateSegmentField(idx: number, field: 'carrier' | 'leadTime' | 'reliability' | 'durationHrs', value: string): void {
    this.builderSegments.update((segs) => {
      const updated = [...segs];
      updated[idx] = { ...updated[idx], [field]: value };
      return updated;
    });
  }

  updateCheckpointField(idx: number, field: 'temperature' | 'certification', value: string): void {
    this.builderCheckpoints.update((cps) => {
      const updated = [...cps];
      updated[idx] = { ...updated[idx], [field]: value };
      return updated;
    });
  }

  getSegmentFromLabel(idx: number): string {
    if (idx === 0) return (this.builderOriginLoc()?.city ?? this.originQuery()) || 'Origin';
    const cp = this.builderCheckpoints()[idx - 1];
    return (cp?.location?.city ?? cp?.query) || `Checkpoint ${idx}`;
  }

  getSegmentToLabel(idx: number): string {
    const cps = this.builderCheckpoints();
    if (idx === cps.length) return (this.builderDestLoc()?.city ?? this.destQuery()) || 'Destination';
    const cp = cps[idx];
    return (cp?.location?.city ?? cp?.query) || `Checkpoint ${idx + 1}`;
  }

  getOriginLabel(): string {
    return (this.builderOriginLoc()?.city ?? this.originQuery()) || 'Origin';
  }

  getDestLabel(): string {
    return (this.builderDestLoc()?.city ?? this.destQuery()) || 'Destination';
  }

  exportAnalysis(): void {
    const kpis = this.analysisKpis()
      .map((m) => `${m.label}: ${m.value} (${m.detail})`)
      .join('\n');
    const lanes = this.lanePerformanceRows()
      .map((row) => `${row.label}: ${row.title} | Score: ${row.score} | Duration: ${row.duration} | Risk: ${row.riskLevel} | On-Time: ${row.onTimeRate}`)
      .join('\n');
    const risks = this.filteredReportRows()
      .map((row) => `${row.name} | ${row.owner} | ${row.variance} | ${row.status} | ${row.updatedLabel}`)
      .join('\n');

    this.downloadFile(
      `lane-analysis-${this.buildFileDateStamp()}.txt`,
      `4VISO Analysis Export\nGenerated: ${new Date().toLocaleString()}\nPeriod: ${this.analysisRange()}\n\nKey Performance Indicators\n${kpis}\n\nLane Performance\n${lanes}\n\nRisk Events\n${risks}\n`,
      'text/plain;charset=utf-8',
    );
    this.showToast('Analysis exported.', 'success');
  }

  beginAddStop(): void {
    this.editingStopId.set(null);
    this.stopDraft = this.createLaneStopDraft();
    this.stopFormOpen.set(true);
  }

  editStop(stop: LaneStop): void {
    this.editingStopId.set(stop.id);
    this.stopDraft = this.createLaneStopDraft(stop);
    this.stopFormOpen.set(true);
  }

  cancelStopForm(): void {
    this.stopFormOpen.set(false);
    this.editingStopId.set(null);
    this.stopDraft = this.createLaneStopDraft();
  }

  saveStop(): void {
    const draft = this.stopDraft;
    if (!draft.code.trim() || !draft.name.trim() || !draft.location.trim()) {
      this.showToast('Code, name, and location are required for a stop.', 'warning');
      return;
    }

    const currentId = this.editingStopId();
    const nextStop: LaneStop = {
      id: currentId ?? this.nextLaneStopId(),
      code: draft.code.trim().toUpperCase(),
      name: draft.name.trim(),
      location: draft.location.trim(),
      type: draft.type.trim() || 'Checkpoint',
      temperature: draft.temperature.trim() || this.routeConfig.temperature,
      complianceStatus: draft.complianceStatus.trim() || 'Pending Review',
      riskTag: draft.riskTag.trim() || 'Risk Moderate',
      riskTone: this.inferRiskTone(draft.riskTag),
      leadTime: draft.leadTime.trim() || 'TBD',
      laneLabel: draft.laneLabel.trim() || 'Lane Stop',
      facility: draft.facility.trim() || 'Operations',
      reliability: draft.reliability.trim() || undefined,
      summary: draft.summary.trim() || 'Manual lane update created from the planner.',
      planItems: this.buildPlanItemsFromDraft(draft),
    };

    const activeId = this.activeLaneId();
    const isCustom = this.customLanes().some((l) => l.id === activeId);
    if (isCustom) {
      this.customLanes.update((lanes) =>
        lanes.map((lane) => {
          if (lane.id !== activeId) return lane;
          const stops = currentId === null
            ? [...lane.stops, nextStop]
            : lane.stops.map((s) => (s.id === currentId ? nextStop : s));
          return { ...lane, stops };
        }),
      );
    } else if (activeId === 'main') {
      this.laneStops.update((stops) => {
        if (currentId === null) return [...stops, nextStop];
        return stops.map((stop) => (stop.id === currentId ? nextStop : stop));
      });
    } else {
      this.customBuiltinStops.update((cs) => {
        const existing = cs[activeId] ?? this.activeLane().stops;
        const updated = currentId === null
          ? [...existing, nextStop]
          : existing.map((s) => (s.id === currentId ? nextStop : s));
        return { ...cs, [activeId]: updated };
      });
    }

    if (currentId !== null && !this.expandedPlanIds().includes(currentId)) {
      this.expandedPlanIds.update((ids) => [...ids, currentId]);
    }

    this.persistState();
    this.stopFormOpen.set(false);
    this.editingStopId.set(null);
    this.stopDraft = this.createLaneStopDraft();
    this.showToast(currentId === null ? 'Stop added.' : 'Stop updated.', 'success');
  }

  deleteStop(id: number): void {
    const activeId = this.activeLaneId();
    const isCustom = this.customLanes().some((l) => l.id === activeId);
    if (isCustom) {
      this.customLanes.update((lanes) =>
        lanes.map((lane) =>
          lane.id !== activeId ? lane : { ...lane, stops: lane.stops.filter((s) => s.id !== id) },
        ),
      );
    } else if (activeId === 'main') {
      this.laneStops.update((stops) => stops.filter((stop) => stop.id !== id));
    } else {
      this.customBuiltinStops.update((cs) => {
        const existing = cs[activeId] ?? this.activeLane().stops;
        return { ...cs, [activeId]: existing.filter((s) => s.id !== id) };
      });
    }
    this.expandedPlanIds.update((ids) => ids.filter((entry) => entry !== id));
    if (this.editingStopId() === id) this.cancelStopForm();
    this.persistState();
    this.showToast('Stop deleted.', 'warning');
  }

  togglePlan(id: number): void {
    this.expandedPlanIds.update((ids) =>
      ids.includes(id) ? ids.filter((entry) => entry !== id) : [...ids, id],
    );
  }

  isPlanExpanded(id: number): boolean {
    return this.expandedPlanIds().includes(id);
  }

  getPlanToggleLabel(stop: LaneStop): string {
    return this.isPlanExpanded(stop.id)
      ? `Hide alternatives (${stop.planItems.length})`
      : `View alternatives (${stop.planItems.length})`;
  }

  applyReportViewMode(mode: ReportViewMode): void {
    this.reportViewMode.set(mode);
  }

  beginAddReport(): void {
    this.editingReportId.set(null);
    this.reportDraft = this.createReportDraft();
    this.reportFormOpen.set(true);
  }

  editReport(row: ReportRow): void {
    this.editingReportId.set(row.id);
    this.reportDraft = this.createReportDraft(row);
    this.reportFormOpen.set(true);
  }

  cancelReportForm(): void {
    this.reportFormOpen.set(false);
    this.editingReportId.set(null);
    this.reportDraft = this.createReportDraft();
  }

  saveReport(): void {
    const draft = this.reportDraft;
    if (!draft.name.trim() || !draft.owner.trim()) {
      this.showToast('Risk scenario name and owner are required.', 'warning');
      return;
    }

    const currentId = this.editingReportId();
    const nextReport: ReportRow = {
      id: currentId ?? this.nextReportId(),
      name: draft.name.trim(),
      owner: draft.owner.trim(),
      status: draft.status.trim() || 'Draft',
      variance: draft.variance.trim() || 'Low',
      varianceTone: this.inferVarianceTone(draft.variance),
      updatedOn: draft.updatedOn || this.todayIso(),
      updatedLabel: this.formatDateLabel(draft.updatedOn || this.todayIso()),
    };

    this.reportRows.update((rows) => {
      if (currentId === null) {
        return [...rows, nextReport];
      }
      return rows.map((row) => (row.id === currentId ? nextReport : row));
    });

    this.persistState();
    this.reportFormOpen.set(false);
    this.editingReportId.set(null);
    this.reportDraft = this.createReportDraft();
    this.showToast(currentId === null ? 'Risk scenario added.' : 'Risk scenario updated.', 'success');
  }

  deleteReport(id: number): void {
    this.reportRows.update((rows) => rows.filter((row) => row.id !== id));

    if (this.editingReportId() === id) {
      this.cancelReportForm();
    }

    this.persistState();
    this.showToast('Risk scenario deleted.', 'warning');
  }

  setAnalysisRange(range: AnalysisRange): void {
    this.analysisRange.set(range);
  }

  isAnalysisRange(range: AnalysisRange): boolean {
    return this.analysisRange() === range;
  }

  setAnalysisLaneFilter(laneId: LaneVariantId | 'all'): void {
    this.analysisLaneFilter.set(laneId);
  }

  getBarWidth(bar: BarChartEntry): number {
    return Math.min(100, Math.round((bar.value / bar.maxValue) * 100));
  }

  trackById(_index: number, item: { id: number }): number {
    return item.id;
  }

  trackByIndex(index: number): number {
    return index;
  }

  getPlanItemCompany(item: PlanItem): string {
    return this.extractPlanItemValue(item.detail, ['Company', 'Operator']) ?? '4VISO Partner Network';
  }

  getPlanItemMode(item: PlanItem): string {
    return this.extractPlanItemValue(item.detail, ['Mode']) ?? 'Standard handling';
  }

  getPlanItemCertification(item: PlanItem): string {
    return (
      this.extractPlanItemValue(item.detail, ['Certification']) ??
      this.extractPlanItemValue(item.detail, ['Time']) ??
      'Validated handling'
    );
  }

  getAlternativeRoleLabel(index: number): string {
    if (index === 0) return 'Backup Route';
    if (index === 1) return 'Emergency Route';
    return `Alt ${index + 1}`;
  }

  getTransportModeIconType(mode: string): string {
    const normalized = (mode ?? '').toLowerCase();
    if (normalized.includes('air') || normalized.includes('charter')) return 'airplane';
    if (normalized.includes('ground') || normalized.includes('reefer')) return 'truck';
    if (normalized.includes('final mile') || normalized.includes('van') || normalized.includes('courier')) return 'courier';
    if (normalized.includes('rail') || normalized.includes('train')) return 'train';
    if (normalized.includes('sea') || normalized.includes('ship')) return 'ship';
    return 'truck';
  }

  getTransportModeLabel(mode: string): string {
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

  getStopAtIndex(index: number): LaneStop | null {
    return this.activeLaneStops()[index] ?? null;
  }

  getBuilderStopAtIndex(index: number): LaneStop | null {
    return this.filteredLaneStops()[index] ?? null;
  }

  getTransportCarrierFromStop(stop: LaneStop | null): string {
    if (!stop) return '';
    const planItem = stop.planItems[0];
    if (planItem) {
      const company = this.getPlanItemCompany(planItem);
      if (company && company !== '4VISO Partner Network') return company;
    }
    return stop.facility;
  }

  getTransportCarrierForConnector(stopIndex: number): string {
    return this.getTransportCarrierFromStop(this.getStopAtIndex(stopIndex));
  }

  getLaneRiskScoreNum(lane: LaneVariant): number {
    return this.laneRiskProfiles().get(lane.id)?.riskScore ?? 5;
  }

  getLegReliabilityDisplay(stopIndex: number): string {
    return this.deriveLegReliability(this.activeLaneStops()[stopIndex] ?? null);
  }

  getLegRiskScore(stopIndex: number): number {
    return this.deriveLegRiskScore(this.activeLaneStops()[stopIndex] ?? null);
  }

  getLegRiskLabel(stopIndex: number): string {
    const stop = this.activeLaneStops()[stopIndex];
    if (!stop) return 'Low';
    return stop.riskTone === 'negative' ? 'High' : stop.riskTone === 'warning' ? 'Moderate' : 'Low';
  }

  getWhyRecommended(lane: LaneVariant): string {
    const primaryLane = this.activeGroup()?.primary;
    if (!primaryLane || lane.id === primaryLane.id) return '';
    const primaryRisk = this.getLaneRiskScoreNum(primaryLane);
    const thisRisk = this.getLaneRiskScoreNum(lane);
    const reasons: string[] = [];
    if (thisRisk < primaryRisk) {
      reasons.push(`lower risk score (${thisRisk.toFixed(1)} vs ${primaryRisk.toFixed(1)})`);
    }
    const primaryOnTime = parseFloat(this.getOnTimeForRoute(primaryLane.id)) || 94;
    const thisOnTime = parseFloat(this.getOnTimeForRoute(lane.id)) || 94;
    if (thisOnTime > primaryOnTime) {
      reasons.push(`higher on-time rate (${thisOnTime}% vs ${primaryOnTime}%)`);
    }
    return reasons.length
      ? `Recommended: ${reasons.join(' and ')}.`
      : 'Stable route with no active disruptions.';
  }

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

  getLaneRiskClass(lane: LaneVariant): string {
    return this.laneRiskProfiles().get(lane.id)?.riskClass ?? 'Medium Risk';
  }

  absVal(n: number): number { return Math.abs(n); }

  private deriveLegReliability(stop: LaneStop | null): string {
    if (!stop) return '95%';
    if (stop.reliability) return stop.reliability;
    if (stop.riskTone === 'negative') return '71%';
    if (stop.riskTone === 'warning') return '84%';
    const values = ['97%', '95%', '98%', '96%'];
    return values[stop.id % values.length] ?? '95%';
  }

  private deriveLegRiskScore(stop: LaneStop | null): number {
    if (!stop) return 2;
    if (stop.riskTone === 'negative') return stop.alertNote ? 8 : 7;
    if (stop.riskTone === 'warning') return stop.alertNote ? 6 : 5;
    return 2;
  }

  private computeRiskProfile(lane: LaneVariant, backupCount: number): RouteRiskProfile {
    const stops = lane.stops;
    if (!stops.length) {
      return {
        riskScore: 1, healthScore: 91, riskClass: 'Low Risk', tone: 'positive',
        modeRisk: 0, complexityRisk: 0, reliabilityRisk: 0, lengthRisk: 0, backupFactor: -1.5,
        avgReliability: 100, backupCount,
      };
    }

    // Factor 1 — Transport mode risk (average across all stops)
    let totalModeRisk = 0;
    stops.forEach(stop => {
      const typeLower = (stop.type ?? '').toLowerCase();
      let modeRisk = 4.5;
      for (const [keyword, risk] of TRANSPORT_MODE_RISK_MAP) {
        if (typeLower.includes(keyword)) { modeRisk = risk; break; }
      }
      totalModeRisk += modeRisk;
    });
    const modeRisk = totalModeRisk / stops.length;

    // Factor 2 — Checkpoint complexity (intermediate stops only)
    const checkpoints = Math.max(0, stops.length - 2);
    const complexityRisk = Math.min(3, checkpoints);

    // Factor 3 — Carrier reliability
    const reliabilities = stops.map(stop => {
      if (stop.reliability) {
        const r = parseFloat(stop.reliability);
        if (!isNaN(r) && r >= 0 && r <= 100) return r;
      }
      if (stop.riskTone === 'negative') return 68;
      if (stop.riskTone === 'warning') return 82;
      return 95;
    });
    const avgReliability = reliabilities.reduce((a, b) => a + b, 0) / reliabilities.length;
    const reliabilityRisk = avgReliability >= 95 ? 0.5 : avgReliability >= 85 ? 2.5 : 5.0;

    // Factor 4 — Route length proxy (stop count × mode class)
    const hasLongHaul = stops.some(s => {
      const t = (s.type ?? '').toLowerCase();
      return t.includes('air') || t.includes('sea') || t.includes('ocean') || t.includes('ship');
    });
    const lengthRisk = hasLongHaul
      ? Math.min(2.5, 0.5 + stops.length * 0.4)
      : Math.min(1.5, stops.length * 0.2);

    // Factor 5 — Backup availability (negative value = reduces risk)
    const backupFactor = backupCount >= 2 ? -1.5 : backupCount === 1 ? -0.7 : 1.5;

    // Weighted composite (normalized 1–10)
    const rawScore = modeRisk * 0.30 + complexityRisk * 0.80 + reliabilityRisk * 0.25 + lengthRisk * 0.35 + backupFactor;
    const riskScore = Math.round(Math.min(10, Math.max(1, rawScore)) * 10) / 10;

    // Health score 0–100
    const criticals = stops.filter(s => s.riskTone === 'negative').length;
    const warnings  = stops.filter(s => s.riskTone === 'warning').length;
    const certIssues = stops.filter(s =>
      s.complianceStatus.toLowerCase().includes('expired') ||
      s.complianceStatus.toLowerCase().includes('pending')
    ).length;
    // Structural cost: every stop introduces inherent complexity
    const stopCost = stops.length * 0.5;
    // Risk penalty; multiplier keeps mid-range routes (riskScore ~3–5) in the 80–90 band
    const riskPenalty = (riskScore - 1) * 5;
    // Reliability adjustment centered at 93 with small effect — avoids inflating clean routes
    const reliabilityAdjust = (avgReliability - 93) * 0.25;
    // Backup bonus capped so it cannot push clean routes to 100
    const backupBonus = Math.min(3.0, backupCount * 1.5);
    const healthRaw = 97
      - riskPenalty
      - stopCost
      - criticals * 10
      - warnings * 4
      - certIssues * 3
      + reliabilityAdjust
      + backupBonus;
    // Hard cap at 96 — a score of 100 should be practically impossible
    const healthScore = Math.round(Math.min(96, Math.max(0, healthRaw)));

    // Classification
    const riskClass = riskScore <= 3 ? 'Low Risk'
      : riskScore <= 6 ? 'Medium Risk'
      : riskScore <= 8 ? 'High Risk'
      : 'Critical Risk';
    const tone: RiskTone = riskScore <= 3 ? 'positive' : riskScore <= 6 ? 'warning' : 'negative';

    return {
      riskScore, healthScore, riskClass, tone,
      modeRisk: Math.round(modeRisk * 10) / 10,
      complexityRisk,
      reliabilityRisk: Math.round(reliabilityRisk * 10) / 10,
      lengthRisk: Math.round(lengthRisk * 10) / 10,
      backupFactor,
      avgReliability: Math.round(avgReliability * 10) / 10,
      backupCount,
    };
  }

  private buildFixedScalePath(values: number[], minScale: number, maxScale: number): string {
    const width = 100;
    const height = 42;
    const range = maxScale - minScale;
    const step = width / Math.max(values.length - 1, 1);
    return values
      .map((value, index) => {
        const x = Number((index * step).toFixed(2));
        const clamped = Math.max(minScale, Math.min(maxScale, value));
        const y = Number((height - ((clamped - minScale) / range) * (height - 4) - 2).toFixed(2));
        return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ');
  }

  private buildFixedScaleAreaPath(values: number[], minScale: number, maxScale: number): string {
    const width = 100;
    const height = 42;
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

  openLaneGroup(groupId: LaneGroupId): void {
    const allGroups = [...this.laneGroupsWithRoutes(), ...this.customLaneAsGroups()];
    const entry = allGroups.find((e) => e.group.id === groupId);
    if (entry) {
      this.setActiveLane(entry.primary.id);
      void this.router.navigate(['lane-overview']);
    }
  }

  selectRouteInGroup(routeId: LaneVariantId): void {
    this.setActiveLane(routeId);
  }

  getOnTimeForRoute(routeId: LaneVariantId): string {
    const onTimeMap: Record<string, string> = {
      'main':    '94%',
      'lane-2':  '97%',
      'lane-3':  '96%',
      'lane-4':  '91%',
      'lane-5':  '95%',
      'lane-6':  '88%',
      'lane-7':  '93%',
      'lane-8':  '96%',
      'lane-9':  '98%',
      'lane-10': '97%',
      'lane-11': '89%',
      'lane-12': '91%',
      'lane-13': '97%',
      'lane-14': '95%',
      'lane-15': '87%',
      'lane-16': '92%',
      'lane-17': '94%',
    };
    return onTimeMap[routeId] ?? '92%';
  }

  onMapWheel(event: WheelEvent, svgEl: Element): void {
    event.preventDefault();
    const rect = svgEl.getBoundingClientRect();
    const v = this.mapViewBox();
    const scaleX = v.w / rect.width;
    const scaleY = v.h / rect.height;
    const mx = v.x + (event.clientX - rect.left) * scaleX;
    const my = v.y + (event.clientY - rect.top) * scaleY;
    const factor = event.deltaY > 0 ? 1.18 : 0.85;
    const newW = Math.min(360, Math.max(12, v.w * factor));
    const newH = Math.min(220, Math.max(7.3, v.h * factor));
    const newX = Math.max(0, Math.min(360 - newW, mx - (mx - v.x) * (newW / v.w)));
    const newY = Math.max(0, Math.min(220 - newH, my - (my - v.y) * (newH / v.h)));
    this.mapViewBox.set({ x: newX, y: newY, w: newW, h: newH });
  }

  onMapMouseDown(event: MouseEvent): void {
    if (event.button !== 0) return;
    const v = this.mapViewBox();
    this.mapDragOrigin = { mouseX: event.clientX, mouseY: event.clientY, vbX: v.x, vbY: v.y };
  }

  onMapMouseMove(event: MouseEvent, svgEl: Element): void {
    if (!this.mapDragOrigin) return;
    const rect = svgEl.getBoundingClientRect();
    const v = this.mapViewBox();
    const scaleX = v.w / rect.width;
    const scaleY = v.h / rect.height;
    const dx = (event.clientX - this.mapDragOrigin.mouseX) * scaleX;
    const dy = (event.clientY - this.mapDragOrigin.mouseY) * scaleY;
    const newX = Math.max(0, Math.min(360 - v.w, this.mapDragOrigin.vbX - dx));
    const newY = Math.max(0, Math.min(220 - v.h, this.mapDragOrigin.vbY - dy));
    this.mapViewBox.set({ x: newX, y: newY, w: v.w, h: v.h });
  }

  onMapMouseUp(): void {
    this.mapDragOrigin = null;
  }

  onMapZoomIn(): void {
    const v = this.mapViewBox();
    const cx = v.x + v.w / 2;
    const cy = v.y + v.h / 2;
    const newW = Math.max(12, v.w * 0.75);
    const newH = Math.max(7.3, v.h * 0.75);
    this.mapViewBox.set({ x: Math.max(0, cx - newW / 2), y: Math.max(0, cy - newH / 2), w: newW, h: newH });
  }

  onMapZoomOut(): void {
    const v = this.mapViewBox();
    const cx = v.x + v.w / 2;
    const cy = v.y + v.h / 2;
    const newW = Math.min(360, v.w * 1.33);
    const newH = Math.min(220, v.h * 1.33);
    this.mapViewBox.set({ x: Math.max(0, Math.min(360 - newW, cx - newW / 2)), y: Math.max(0, Math.min(220 - newH, cy - newH / 2)), w: newW, h: newH });
  }

  fitMapToRoute(): void {
    this.fitToMapPoints(this.routeMapPoints().map(p => ({ x: p.x, y: p.y })));
  }

  fitMapToBuilderRoute(): void {
    const pts = this.builderMapPoints();
    if (pts.length) this.fitToMapPoints(pts.map(p => ({ x: p.x, y: p.y })));
  }

  mapMarkerTextY(cy: number): string {
    return (cy - parseFloat(this.mapMarkerR()) * 3.2).toFixed(2);
  }

  mapHubTextY(cy: number): string {
    return (cy - parseFloat(this.mapHubR()) * 4.0).toFixed(2);
  }

  onMapCityClick(hub: MapHub, event: Event): void {
    event.stopPropagation();
    const section = this.activeSection();
    if (section === 'lane-builder') {
      if (!this.builderOriginLoc()) {
        this.selectOriginLoc(hub.loc);
      } else if (!this.builderDestLoc()) {
        this.selectDestLoc(hub.loc);
      } else {
        this.builderCheckpoints.update(cps => [...cps, { id: Date.now(), query: hub.loc.city, location: hub.loc, temperature: '2C - 8C (Cold Chain)', certification: '' }]);
        this.builderSegments.update(segs => [...segs, { id: Date.now() + 1, carrier: '', transportMode: 'Air Hub', leadTime: '', riskScore: 3, reliability: '', durationHrs: '' }]);
        setTimeout(() => this.fitMapToBuilderRoute(), 30);
      }
    }
  }

  private fitToMapPoints(points: { x: number; y: number }[]): void {
    if (!points.length) { this.mapViewBox.set({ x: 0, y: 0, w: 360, h: 220 }); return; }
    const xs = points.map(p => p.x);
    const ys = points.map(p => p.y);
    const minX = Math.min(...xs); const maxX = Math.max(...xs);
    const minY = Math.min(...ys); const maxY = Math.max(...ys);
    const rX = Math.max(maxX - minX, 18); const rY = Math.max(maxY - minY, 11);
    const padX = rX * 0.45; const padY = rY * 0.45;
    const x = Math.max(0, minX - padX);
    const y = Math.max(0, minY - padY);
    const w = Math.min(360 - x, rX + padX * 2);
    const h = Math.min(220 - y, rY + padY * 2);
    this.mapViewBox.set({ x, y, w, h });
  }

  private buildLaneVariants(): LaneVariant[] {
    const origin = this.laneEndpoints().start;
    const destination = this.laneEndpoints().destination;
    const originCode = this.buildLocationCode(origin, 'ORG');
    const destinationCode = this.buildLocationCode(destination, 'DST');
    const baseStops = cloneLaneStops(this.laneStops());

    const mainStops = this.applyRouteEndpoints(baseStops, origin, destination);
    const originStop = mainStops[0];
    const destinationStop = mainStops[mainStops.length - 1];

    const lane2Stops = [
      this.createLaneAnchorStop(originStop, 201, {
        summary: `Origin staging remains aligned to ${origin}.`,
      }),
      this.createScenarioStop(202, {
        code: 'BRU-AIR',
        name: 'Brussels Airport (BRU)',
        location: 'Zaventem, Belgium',
        type: 'Air Hub',
        temperature: 'Cold Room',
        complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: '8-9 Hours',
        laneLabel: 'Transit Hub',
        facility: 'Lufthansa Cargo',
        summary: 'European uplift remains stable for the Chicago contingency route.',
        planItems: [
          {
            label: 'Air Freight',
            detail: 'Company: Lufthansa Cargo   Mode: Controlled Room   Certification: GDP + IATA CEIV',
            status: 'Low',
            tone: 'positive',
          },
        ],
      }),
      this.createScenarioStop(203, {
        code: 'ORD-HUB',
        name: "Chicago O'Hare (ORD) airport",
        location: 'Chicago, USA',
        type: 'Transit Hub',
        temperature: 'Cold Room',
        complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: '13 Hours',
        laneLabel: 'Transfer Hub',
        facility: 'UPS Healthcare',
        summary: 'Chicago capacity remains strong with lower congestion than JFK.',
        planItems: [
          {
            label: 'Plan A - Cross-dock transfer',
            detail: 'Time: 13 Hours   Mode: Transit Hub   Company: UPS Healthcare',
            status: 'Low',
            tone: 'positive',
          },
        ],
      }),
      this.createLaneAnchorStop(destinationStop, 204, {
        summary: `Final delivery stays locked to ${destination}.`,
      }),
    ];

    const lane3Stops = [
      this.createLaneAnchorStop(originStop, 301),
      this.createScenarioStop(302, {
        code: 'BRU-AIR',
        name: 'Brussels Airport (BRU)',
        location: 'Zaventem, Belgium',
        type: 'Air Hub',
        temperature: 'Cold Room',
        complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: '8-10 Hours',
        laneLabel: 'Transit Hub',
        facility: 'Swissport Pharma',
        summary: 'Primary export node stays green before rerouting southbound.',
      }),
      this.createScenarioStop(303, {
        code: 'ATL-HUB',
        name: 'Hartsfield-Jackson Atlanta airport',
        location: 'Atlanta, USA',
        type: 'Transit Hub',
        temperature: 'Cold Room',
        complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: '13 Hours',
        laneLabel: 'Transfer Hub',
        facility: 'UPS Healthcare',
        summary: 'Atlanta keeps a balanced risk profile and strong domestic uplift windows.',
        planItems: [
          {
            label: 'Plan A - Delta transfer',
            detail: 'Time: 13 Hours   Mode: Transit Hub   Company: UPS Healthcare',
            status: 'Low',
            tone: 'positive',
          },
        ],
      }),
      this.createLaneAnchorStop(destinationStop, 304),
    ];

    const lane4Stops = [
      this.createLaneAnchorStop(originStop, 401),
      this.createScenarioStop(402, {
        code: 'AMS-HUB',
        name: 'Amsterdam Airport (AMS)',
        location: 'Amsterdam, Netherlands',
        type: 'Air Hub',
        temperature: 'Cool Room',
        complianceStatus: 'GDP + CEIV Pharma',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: '10-11 Hours',
        laneLabel: 'Transit Hub',
        facility: 'KLM Cargo',
        summary: 'Amsterdam provides a robust westbound handoff with strong cool-room coverage.',
      }),
      this.createScenarioStop(403, {
        code: 'ORD-HUB',
        name: "Chicago O'Hare (ORD) airport",
        location: 'Chicago, USA',
        type: 'Transit Hub',
        temperature: 'Cold Room',
        complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: '12 Hours',
        laneLabel: 'Transfer Hub',
        facility: 'FedEx Healthcare',
        summary: 'Dual-hub fallback reduces pressure on the transatlantic handoff.',
      }),
      this.createLaneAnchorStop(destinationStop, 404),
    ];

    const lane5Stops = [
      this.createLaneAnchorStop(originStop, 501),
      this.createScenarioStop(502, {
        code: 'BRU-AIR',
        name: 'Brussels Airport (BRU)',
        location: 'Zaventem, Belgium',
        type: 'Air Hub',
        temperature: 'Cold Room',
        complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: '8-9 Hours',
        laneLabel: 'Transit Hub',
        facility: 'Lufthansa Cargo',
        summary: 'Departure timing is preserved for the Dallas route option.',
      }),
      this.createScenarioStop(503, {
        code: 'DFW-HUB',
        name: 'Dallas airport (DFW)',
        location: 'Dallas, USA',
        type: 'Transit Hub',
        temperature: 'Cool Room',
        complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low',
        riskTone: 'positive',
        leadTime: '13-14 Hours',
        laneLabel: 'Transfer Hub',
        facility: 'UPS Healthcare',
        summary: 'Dallas offers a wider domestic recovery window for west coast delivery.',
      }),
      this.createLaneAnchorStop(destinationStop, 504),
    ];

    const lane6Stops = [
      this.createLaneAnchorStop(originStop, 601),
      this.createScenarioStop(602, {
        code: 'AIR-CHT',
        name: 'Direct Air Charter',
        location: 'Atlantic Pharma Corridor',
        type: 'Direct Charter',
        temperature: '2C - 8C',
        complianceStatus: 'GDP / Charter',
        riskTag: 'Risk Moderate',
        riskTone: 'warning',
        leadTime: '14.5 Hours',
        laneLabel: 'Air Charter',
        facility: '4VISO Rapid Air',
        summary: 'Premium charter bypasses transfer hubs and reduces total elapsed time.',
        alertNote: 'Higher operating cost and limited carrier availability.',
        planItems: [
          {
            label: 'Plan A - Direct charter uplift',
            detail: 'Time: 14.5 Hours   Mode: Direct Charter   Company: 4VISO Rapid Air',
            status: 'Priority',
            tone: 'warning',
          },
        ],
      }),
      this.createLaneAnchorStop(destinationStop, 603, {
        summary: `Direct-to-destination route preserved for ${destination}.`,
      }),
    ];

    // ── Group C: US East Coast — Boston Pharma ─────────────────────
    const lane7Stops = [
      this.createLaneAnchorStop(originStop, 701, { summary: 'Origin staging aligned for Boston biotech corridor shipment.' }),
      this.createScenarioStop(702, {
        code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium',
        type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours',
        laneLabel: 'Export Hub', facility: 'Brussels Airlines Cargo',
        summary: 'EU export confirmed for Boston-bound pharma consignment.',
      }),
      this.createScenarioStop(703, {
        code: 'JFK-HUB', name: 'JFK International Airport', location: 'New York, USA',
        type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '9-10 Hours',
        laneLabel: 'US Entry Hub', facility: 'FedEx Express',
        summary: 'US customs entry and onward transfer to Boston Logan.',
      }),
      this.createScenarioStop(704, {
        code: 'BOS-AIR', name: 'Boston Logan Airport (BOS)', location: 'Boston, USA',
        type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'FDA Compliant',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours',
        laneLabel: 'Regional Hub', facility: 'DHL Express',
        summary: 'Boston Logan provides direct pharmaceutical intake for the New England distribution network.',
      }),
      this.createScenarioStop(705, {
        code: 'BOS-DC', name: 'Boston Distribution Center', location: 'Boston, USA',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'FDA Compliant',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'Cardinal Health',
        summary: 'Boston DC serves the New England biotech and hospital pharmacy network.',
      }),
    ];

    const lane8Stops = [
      this.createLaneAnchorStop(originStop, 801, { summary: 'Origin staging prepared for streamlined Boston delivery.' }),
      this.createScenarioStop(802, {
        code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium',
        type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '7-8 Hours',
        laneLabel: 'Export Hub', facility: 'Lufthansa Cargo',
        summary: 'Direct BOS-bound consignment exits EU on an accelerated uplift window.',
      }),
      this.createScenarioStop(803, {
        code: 'JFK-HUB', name: 'JFK International Airport', location: 'New York, USA',
        type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8 Hours',
        laneLabel: 'US Entry Hub', facility: 'UPS Healthcare',
        summary: 'Reduced JFK dwell time with pre-cleared FDA customs documentation.',
      }),
      this.createScenarioStop(804, {
        code: 'BOS-DC', name: 'Boston Distribution Center', location: 'Boston, USA',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'FDA Compliant',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'AmerisourceBergen',
        summary: 'Direct delivery bypasses Logan airport transfer, reducing total elapsed time by ~4 hours.',
      }),
    ];

    // ── Group D: EU Distribution — Frankfurt Hub ────────────────────
    const lane9Stops = [
      this.createLaneAnchorStop(originStop, 901, { summary: 'Origin staging for EU intra-continental distribution to Frankfurt.' }),
      this.createScenarioStop(902, {
        code: 'AMS-HUB', name: 'Amsterdam Airport Schiphol', location: 'Amsterdam, Netherlands',
        type: 'Air Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV Pharma',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '4-5 Hours',
        laneLabel: 'EU Transfer Hub', facility: 'KLM Cargo',
        summary: 'AMS-certified GDP cross-dock maintains cold integrity for the short-haul Frankfurt leg.',
      }),
      this.createScenarioStop(903, {
        code: 'FRA-HUB', name: 'Frankfurt Airport (FRA)', location: 'Frankfurt, Germany',
        type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours',
        laneLabel: 'Import Hub', facility: 'Lufthansa Cargo',
        summary: 'Frankfurt serves as the primary EU pharmaceutical import and Central European distribution gateway.',
      }),
      this.createScenarioStop(904, {
        code: 'FRA-DC', name: 'Frankfurt Distribution Center', location: 'Frankfurt, Germany',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'Rhenus Healthcare',
        summary: 'Frankfurt DC provides same-day put-away for Central European hospital supply chains.',
      }),
    ];

    const lane10Stops = [
      this.createLaneAnchorStop(originStop, 1001, { summary: 'Origin staging for Paris CDG backup route to Frankfurt.' }),
      this.createScenarioStop(1002, {
        code: 'CDG-HUB', name: 'Paris Charles de Gaulle Airport', location: 'Paris, France',
        type: 'Air Hub', temperature: 'Cool Room', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours',
        laneLabel: 'EU Transfer Hub', facility: 'Air France Cargo',
        summary: 'CDG backup route reduces transit time versus AMS when Amsterdam capacity is constrained.',
      }),
      this.createScenarioStop(1003, {
        code: 'FRA-DC', name: 'Frankfurt Distribution Center', location: 'Frankfurt, Germany',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'Rhenus Healthcare',
        summary: 'Arrives Frankfurt DC via CDG with full cold-chain continuity and GDP compliance preserved.',
      }),
    ];

    // ── Group E: Asia-Pacific — Sydney Express ──────────────────────
    const lane11Stops = [
      this.createLaneAnchorStop(originStop, 1101, { summary: 'Long-haul consignment staged for the Asia-Pacific corridor.' }),
      this.createScenarioStop(1102, {
        code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium',
        type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours',
        laneLabel: 'Export Hub', facility: 'Brussels Airlines Cargo',
        summary: 'APAC consignment enters EU export lane with full GDP and TGA documentation.',
      }),
      this.createScenarioStop(1103, {
        code: 'DXB-HUB', name: 'Dubai International Airport', location: 'Dubai, UAE',
        type: 'Transit Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '10-11 Hours',
        laneLabel: 'APAC Gateway', facility: 'Emirates SkyCargo',
        summary: 'Dubai SkyCargo serves as the primary APAC gateway with dedicated pharma facilities.',
      }),
      this.createScenarioStop(1104, {
        code: 'SIN-HUB', name: 'Singapore Changi Airport', location: 'Singapore',
        type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours',
        laneLabel: 'Southeast Asia Hub', facility: 'Singapore Airlines Cargo',
        summary: 'Changi connects the Middle East corridor to Oceania with minimal dwell time.',
      }),
      this.createScenarioStop(1105, {
        code: 'SYD-DC', name: 'Sydney Distribution Center', location: 'Sydney, Australia',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'TGA Compliant',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'DHL Supply Chain',
        summary: 'Sydney DC serves Eastern Australia pharmaceutical hospital networks under TGA cold-chain protocol.',
      }),
    ];

    const lane12Stops = [
      this.createLaneAnchorStop(originStop, 1201, { summary: 'Streamlined APAC staging for direct Dubai–Sydney backup route.' }),
      this.createScenarioStop(1202, {
        code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium',
        type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours',
        laneLabel: 'Export Hub', facility: 'Lufthansa Cargo',
        summary: 'APAC direct export from Brussels with pre-cleared TGA documentation and faster uplift.',
      }),
      this.createScenarioStop(1203, {
        code: 'DXB-HUB', name: 'Dubai International Airport', location: 'Dubai, UAE',
        type: 'Transit Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '10-11 Hours',
        laneLabel: 'APAC Gateway', facility: 'Emirates SkyCargo',
        summary: 'Dubai direct to Sydney reduces total elapsed time by bypassing the Singapore transfer hub.',
      }),
      this.createScenarioStop(1204, {
        code: 'SYD-DC', name: 'Sydney Distribution Center', location: 'Sydney, Australia',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'TGA Compliant',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'Sigma Healthcare',
        summary: 'Direct Dubai–Sydney delivery saves approximately 4 hours versus the primary DXB+SIN route.',
      }),
    ];

    // ── Group F: Nordic Pharma — Stockholm Lane ─────────────────────
    const lane13Stops = [
      this.createLaneAnchorStop(originStop, 1301, { summary: 'Nordic corridor staging from Brussels pharmaceutical hub.' }),
      this.createScenarioStop(1302, {
        code: 'AMS-HUB', name: 'Amsterdam Airport Schiphol', location: 'Amsterdam, Netherlands',
        type: 'Air Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV Pharma',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours',
        laneLabel: 'Nordic Gateway', facility: 'KLM Cargo',
        summary: 'Amsterdam provides direct northbound service to Stockholm with strong SLA coverage.',
      }),
      this.createScenarioStop(1303, {
        code: 'ARN-HUB', name: 'Stockholm Arlanda Airport', location: 'Stockholm, Sweden',
        type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3 Hours',
        laneLabel: 'Nordic Hub', facility: 'SAS Cargo',
        summary: 'Arlanda customs clearance is expedited for pre-registered GDP pharma consignments.',
      }),
      this.createScenarioStop(1304, {
        code: 'STO-DC', name: 'Stockholm Distribution Center', location: 'Stockholm, Sweden',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'Tamro AB',
        summary: 'Stockholm DC covers the Scandinavian healthcare and hospital pharmacy network under full GDP compliance.',
      }),
    ];

    const lane14Stops = [
      this.createLaneAnchorStop(originStop, 1401, { summary: 'Nordic backup route staged for Frankfurt connection to Stockholm.' }),
      this.createScenarioStop(1402, {
        code: 'FRA-HUB', name: 'Frankfurt Airport (FRA)', location: 'Frankfurt, Germany',
        type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '4-5 Hours',
        laneLabel: 'EU Transit Hub', facility: 'Lufthansa Cargo',
        summary: 'Frankfurt provides robust northbound connectivity when Amsterdam capacity is constrained.',
      }),
      this.createScenarioStop(1403, {
        code: 'ARN-DC', name: 'Stockholm Distribution Center', location: 'Stockholm, Sweden',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'Tamro AB',
        summary: 'Frankfurt backup arrives Stockholm within SLA, approximately +2 hours versus the AMS primary.',
      }),
    ];

    const lane15Stops = [
      this.createLaneAnchorStop(originStop, 1501, { summary: 'Emergency Nordic routing staged via Paris and Copenhagen.' }),
      this.createScenarioStop(1502, {
        code: 'CDG-HUB', name: 'Paris Charles de Gaulle Airport', location: 'Paris, France',
        type: 'Air Hub', temperature: 'Cool Room', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Moderate', riskTone: 'warning', leadTime: '4-5 Hours',
        laneLabel: 'Transit Hub', facility: 'Air France Cargo',
        summary: 'Emergency Nordic leg via CDG — capacity available but cold-room windows are limited.',
        alertNote: 'CDG pharma lane has limited cold-room capacity. Monitor uplift windows closely.',
        planItems: [
          {
            label: 'Plan A - CDG cold-room transfer',
            detail: 'Time: 4-5 Hours   Mode: Air Hub   Company: Air France Cargo',
            status: 'Watch', tone: 'warning',
          },
        ],
      }),
      this.createScenarioStop(1503, {
        code: 'CPH-HUB', name: 'Copenhagen Airport (CPH)', location: 'Copenhagen, Denmark',
        type: 'Transit Hub', temperature: 'Cold Room', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '3-4 Hours',
        laneLabel: 'Nordic Relay', facility: 'Scandinavian Airlines Cargo',
        summary: 'Copenhagen serves as a reliable Nordic relay when direct Stockholm uplift is unavailable.',
      }),
      this.createScenarioStop(1504, {
        code: 'ARN-DC', name: 'Stockholm Distribution Center', location: 'Stockholm, Sweden',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'GDP Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'Tamro AB',
        summary: 'Emergency CDG–CPH–ARN route delivers within SLA but with a reduced time buffer.',
      }),
    ];

    // ── Group G: Middle East & India — Mumbai Lane ──────────────────
    const lane16Stops = [
      this.createLaneAnchorStop(originStop, 1601, { summary: 'Middle East–India corridor staging for Mumbai delivery.' }),
      this.createScenarioStop(1602, {
        code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium',
        type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours',
        laneLabel: 'Export Hub', facility: 'Brussels Airlines Cargo',
        summary: 'India-bound consignment exits EU with CDSCO pre-approval and GDP documentation.',
      }),
      this.createScenarioStop(1603, {
        code: 'DXB-HUB', name: 'Dubai International Airport', location: 'Dubai, UAE',
        type: 'Transit Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '6-7 Hours',
        laneLabel: 'Middle East Hub', facility: 'Emirates SkyCargo',
        summary: 'Dubai hub provides reliable India-bound connections with 2x daily Mumbai uplift windows.',
      }),
      this.createScenarioStop(1604, {
        code: 'BOM-DC', name: 'Mumbai Distribution Center', location: 'Mumbai, India',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'CDSCO Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'Mahindra Logistics',
        summary: 'Mumbai DC serves Western India pharmaceutical distribution under CDSCO cold-chain protocol.',
      }),
    ];

    const lane17Stops = [
      this.createLaneAnchorStop(originStop, 1701, { summary: 'Backup Mumbai routing via Qatar Airways Doha hub.' }),
      this.createScenarioStop(1702, {
        code: 'BRU-AIR', name: 'Brussels Airport (BRU)', location: 'Zaventem, Belgium',
        type: 'Air Hub', temperature: 'Cold Room', complianceStatus: 'IATA CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '8-9 Hours',
        laneLabel: 'Export Hub', facility: 'Lufthansa Cargo',
        summary: 'Doha-bound export follows identical EU clearance path as the DXB primary route.',
      }),
      this.createScenarioStop(1703, {
        code: 'DOH-HUB', name: 'Hamad International Airport', location: 'Doha, Qatar',
        type: 'Transit Hub', temperature: 'Cool Room', complianceStatus: 'GDP + CEIV',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: '6-8 Hours',
        laneLabel: 'Middle East Hub', facility: 'Qatar Airways Cargo',
        summary: 'Doha hub offers a competitive alternative to DXB with strong daily Mumbai flight frequency.',
      }),
      this.createScenarioStop(1704, {
        code: 'BOM-DC', name: 'Mumbai Distribution Center', location: 'Mumbai, India',
        type: 'Final Mile Van', temperature: '2C - 8C', complianceStatus: 'CDSCO Certified',
        riskTag: 'Risk Low', riskTone: 'positive', leadTime: 'Receiving Ready',
        laneLabel: 'Destination', facility: 'Mahindra Logistics',
        summary: 'Mumbai DC via Doha — competitive on certain Qatar schedules, arriving slightly ahead of DXB routing.',
      }),
    ];

    const builtInLanes: LaneVariant[] = [
      {
        id: 'main',
        label: 'JFK Primary Route',
        title: `${originCode} → JFK → ${destinationCode}`,
        shipmentId: `PLX-77492-${originCode}`,
        score: '94%',
        duration: '~36 Hours',
        tone: mainStops.some((stop) => stop.riskTone === 'negative')
          ? 'negative'
          : mainStops.some((stop) => stop.riskTone === 'warning')
            ? 'warning'
            : 'positive',
        summary: 'Primary cold-chain lane with active transfer monitoring and live contingency coverage.',
        groupId: 'group-a',
        stops: mainStops,
      },
      {
        id: 'lane-2',
        label: 'ORD Contingency Route',
        title: `${originCode} → ORD → ${destinationCode}`,
        shipmentId: `PLX-88231-${originCode}`,
        score: '98%',
        duration: '32.5 Hours',
        tone: 'positive',
        summary: 'Chicago fallback route with lower congestion and strong cold-room capacity.',
        groupId: 'group-a',
        stops: lane2Stops,
      },
      {
        id: 'lane-3',
        label: 'ATL Contingency Route',
        title: `${originCode} → ATL → ${destinationCode}`,
        shipmentId: `PLX-88408-${originCode}`,
        score: '96%',
        duration: '33.0 Hours',
        tone: 'positive',
        summary: 'Atlanta contingency balances travel time with consistent domestic uplift options.',
        groupId: 'group-a',
        stops: lane3Stops,
      },
      {
        id: 'lane-4',
        label: 'AMS Hub Route',
        title: `${originCode} → AMS → ORD → ${destinationCode}`,
        shipmentId: `PLX-80115-${originCode}`,
        score: '93%',
        duration: '35.2 Hours',
        tone: 'positive',
        summary: 'Dual-hub route adds resilience when primary Brussels transfers tighten.',
        groupId: 'group-b',
        stops: lane4Stops,
      },
      {
        id: 'lane-5',
        label: 'DFW Transfer Route',
        title: `${originCode} → DFW → ${destinationCode}`,
        shipmentId: `PLX-79042-${originCode}`,
        score: '95%',
        duration: '34.8 Hours',
        tone: 'positive',
        summary: 'Dallas lane keeps westbound recovery options open without direct charter costs.',
        groupId: 'group-b',
        stops: lane5Stops,
      },
      {
        id: 'lane-6',
        label: 'Direct Charter Route',
        title: `${originCode} → Direct → ${destinationCode}`,
        shipmentId: `PLX-76011-${originCode}`,
        score: '91%',
        duration: '14.5 Hours',
        tone: 'warning',
        summary: 'Premium direct charter for urgent recovery when transfer hubs are constrained.',
        groupId: 'group-b',
        stops: lane6Stops,
      },
      // ── Group C: US East Coast — Boston Pharma ────────────────────
      {
        id: 'lane-7',
        label: 'BOS Primary Route',
        title: 'BRU → JFK → BOS',
        shipmentId: 'PLX-91203-BRU',
        score: '95%',
        duration: '~34 Hours',
        tone: 'positive',
        summary: 'Primary Boston corridor routing via JFK, serving the New England biotech and hospital supply chain with full cold-chain coverage.',
        groupId: 'group-c',
        stops: lane7Stops,
      },
      {
        id: 'lane-8',
        label: 'BOS Direct Route',
        title: 'BRU → JFK → BOS (Fast Track)',
        shipmentId: 'PLX-91244-BRU',
        score: '97%',
        duration: '~30 Hours',
        tone: 'positive',
        summary: 'Streamlined Boston backup route with reduced JFK dwell time and pre-cleared FDA customs for faster end-to-end delivery.',
        groupId: 'group-c',
        stops: lane8Stops,
      },
      // ── Group D: EU Distribution — Frankfurt Hub ──────────────────
      {
        id: 'lane-9',
        label: 'FRA via AMS Route',
        title: 'BRU → AMS → FRA',
        shipmentId: 'PLX-83047-BRU',
        score: '97%',
        duration: '~18 Hours',
        tone: 'positive',
        summary: 'Primary EU distribution lane via Amsterdam Schiphol. Preferred route for Brussels-to-Frankfurt pharmaceutical deliveries under GDP cold-chain compliance.',
        groupId: 'group-d',
        stops: lane9Stops,
      },
      {
        id: 'lane-10',
        label: 'FRA via CDG Route',
        title: 'BRU → CDG → FRA',
        shipmentId: 'PLX-83091-BRU',
        score: '95%',
        duration: '~14 Hours',
        tone: 'positive',
        summary: 'Faster Frankfurt backup route via Paris CDG. Reduces transit time when Amsterdam capacity or uplift windows are constrained.',
        groupId: 'group-d',
        stops: lane10Stops,
      },
      // ── Group E: Asia-Pacific — Sydney Express ────────────────────
      {
        id: 'lane-11',
        label: 'SYD via DXB + SIN',
        title: 'BRU → DXB → SIN → SYD',
        shipmentId: 'PLX-74219-BRU',
        score: '93%',
        duration: '~52 Hours',
        tone: 'positive',
        summary: 'Long-haul Asia-Pacific primary route via Dubai and Singapore. Full TGA-certified cold-chain coverage for the Australian pharmaceutical distribution network.',
        groupId: 'group-e',
        stops: lane11Stops,
      },
      {
        id: 'lane-12',
        label: 'SYD via DXB Direct',
        title: 'BRU → DXB → SYD',
        shipmentId: 'PLX-74263-BRU',
        score: '91%',
        duration: '~48 Hours',
        tone: 'positive',
        summary: 'Direct Dubai-to-Sydney backup, bypassing Singapore to reduce total transit time by approximately 4 hours on time-critical shipments.',
        groupId: 'group-e',
        stops: lane12Stops,
      },
      // ── Group F: Nordic Pharma — Stockholm Lane ───────────────────
      {
        id: 'lane-13',
        label: 'ARN via AMS Route',
        title: 'BRU → AMS → ARN',
        shipmentId: 'PLX-87332-BRU',
        score: '96%',
        duration: '~16 Hours',
        tone: 'positive',
        summary: 'Primary Nordic distribution lane via Amsterdam to Stockholm Arlanda. Covers Scandinavian hospital and retail pharmacy networks under GDP compliance.',
        groupId: 'group-f',
        stops: lane13Stops,
      },
      {
        id: 'lane-14',
        label: 'ARN via FRA Route',
        title: 'BRU → FRA → ARN',
        shipmentId: 'PLX-87378-BRU',
        score: '93%',
        duration: '~18 Hours',
        tone: 'positive',
        summary: 'Stockholm backup route via Frankfurt. Available when Amsterdam capacity or northbound uplift windows are constrained.',
        groupId: 'group-f',
        stops: lane14Stops,
      },
      {
        id: 'lane-15',
        label: 'ARN via CDG + CPH',
        title: 'BRU → CDG → CPH → ARN',
        shipmentId: 'PLX-87421-BRU',
        score: '88%',
        duration: '~22 Hours',
        tone: 'warning',
        summary: 'Emergency Stockholm route via Paris and Copenhagen. Longer transit time and limited CDG cold-room capacity — use only when primary and backup routes are unavailable.',
        groupId: 'group-f',
        stops: lane15Stops,
      },
      // ── Group G: Middle East & India — Mumbai Lane ─────────────────
      {
        id: 'lane-16',
        label: 'BOM via DXB Route',
        title: 'BRU → DXB → BOM',
        shipmentId: 'PLX-65812-BRU',
        score: '94%',
        duration: '~26 Hours',
        tone: 'positive',
        summary: 'Primary Mumbai route via Dubai. CDSCO-certified cold-chain corridor for the Indian pharmaceutical market with reliable Emirates SkyCargo uplift.',
        groupId: 'group-g',
        stops: lane16Stops,
      },
      {
        id: 'lane-17',
        label: 'BOM via DOH Route',
        title: 'BRU → DOH → BOM',
        shipmentId: 'PLX-65847-BRU',
        score: '92%',
        duration: '~24 Hours',
        tone: 'positive',
        summary: 'Mumbai backup route via Doha. Qatar Airways cargo frequency makes this a competitive alternative to the DXB primary on several schedules.',
        groupId: 'group-g',
        stops: lane17Stops,
      },
    ];

    const propOverrides = this.lanePropertyOverrides();
    const stopOverrides = this.customBuiltinStops();

    const resolvedBuiltIns = builtInLanes.map((lane) => {
      const po = propOverrides[lane.id];
      const so = stopOverrides[lane.id];
      return {
        ...lane,
        ...(po?.label ? { label: po.label } : {}),
        ...(po?.priority !== undefined ? { priority: po.priority } : {}),
        ...(po?.laneStatus !== undefined ? { laneStatus: po.laneStatus } : {}),
        ...(po?.summary ? { summary: po.summary } : {}),
        stops: so ? cloneLaneStops(so) : lane.stops,
      };
    });

    return [
      ...resolvedBuiltIns,
      ...this.customLanes().map((lane) => ({
        ...lane,
        stops: cloneLaneStops(lane.stops),
        isCustom: true,
      })),
    ];
  }

  private createScenarioStop(id: number, stop: Partial<LaneStop> & Pick<LaneStop, 'code' | 'name' | 'location'>): LaneStop {
    return {
      id,
      code: stop.code,
      name: stop.name,
      location: stop.location,
      type: stop.type ?? 'Transit Hub',
      temperature: stop.temperature ?? 'Cold Room',
      complianceStatus: stop.complianceStatus ?? 'Pending Review',
      riskTag: stop.riskTag ?? 'Risk Low',
      riskTone: stop.riskTone ?? 'positive',
      leadTime: stop.leadTime ?? '10 Hours',
      laneLabel: stop.laneLabel ?? 'Lane Stop',
      facility: stop.facility ?? '4VISO Partner Network',
      summary: stop.summary ?? 'Lane scenario generated for the selected contingency route.',
      alertNote: stop.alertNote,
      planItems:
        stop.planItems?.map((item) => ({ ...item })) ?? [
          {
            label: 'Plan A - Standard transfer',
            detail: 'Fallback handling remains available for this checkpoint.',
            status: 'Low',
            tone: stop.riskTone ?? 'positive',
          },
        ],
    };
  }

  private createLaneAnchorStop(baseStop: LaneStop | undefined, id: number, overrides: Partial<LaneStop> = {}): LaneStop {
    return {
      ...(baseStop ?? this.createScenarioStop(id, { code: 'LANE', name: 'Lane Stop', location: 'Unknown' })),
      id,
      ...overrides,
      planItems: (overrides.planItems ?? baseStop?.planItems ?? []).map((item) => ({ ...item })),
    };
  }

  private applyRouteEndpoints(stops: LaneStop[], origin: string, destination: string): LaneStop[] {
    return stops.map((stop, index, allStops) => {
      if (index === 0) {
        return {
          ...stop,
          location: origin,
          name: this.routeConfig.originSite.trim() || stop.name,
          temperature: this.routeConfig.temperature,
          summary: `Origin staging is configured for ${origin}.`,
        };
      }

      if (index === allStops.length - 1) {
        return {
          ...stop,
          location: destination,
          name: this.routeConfig.destinationSite.trim() || stop.name,
          temperature: this.routeConfig.temperature,
          summary: `Destination handling is aligned to ${destination}.`,
        };
      }

      return {
        ...stop,
        temperature: stop.temperature || this.routeConfig.temperature,
      };
    });
  }

  private getLocationSuggestions(query: string): LogisticsLocation[] {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return LOGISTICS_LOCATIONS.filter(
      (loc) =>
        loc.searchTerms.some((term) => term.includes(q)) ||
        loc.city.toLowerCase().includes(q) ||
        loc.code.toLowerCase().includes(q) ||
        loc.country.toLowerCase().includes(q),
    );
  }

  private buildLocationCode(location: string, fallback: string): string {
    const normalized = location.trim().toLowerCase();
    if (normalized.includes('brussels')) return 'BRU';
    if (normalized.includes('los angeles') || normalized.includes('lax')) return 'LAX';
    if (normalized.includes('new york') || normalized.includes('jfk')) return 'JFK';
    if (normalized.includes('chicago') || normalized.includes('ord')) return 'ORD';
    if (normalized.includes('atlanta') || normalized.includes('atl')) return 'ATL';
    if (normalized.includes('amsterdam') || normalized.includes('ams')) return 'AMS';
    if (normalized.includes('dallas') || normalized.includes('dfw')) return 'DFW';

    const letters = location.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
    return letters || fallback;
  }

  private async loadMapGeometry(): Promise<void> {
    if (typeof window === 'undefined' || typeof fetch !== 'function') {
      return;
    }

    try {
      const [landPaths, countryPaths] = await Promise.all([
        this.fetchGeoJsonPaths(WORLD_LAND_ASSET_PATH),
        this.fetchGeoJsonPaths(WORLD_COUNTRY_ASSET_PATH),
      ]);
      this.worldLandPaths.set(landPaths);
      this.worldCountryPaths.set(countryPaths);
    } catch {
      this.worldLandPaths.set([]);
      this.worldCountryPaths.set([]);
    }
  }

  private async fetchGeoJsonPaths(assetPath: string): Promise<string[]> {
    const response = await fetch(assetPath);
    if (!response.ok) {
      throw new Error(`Unable to load map asset: ${assetPath}`);
    }

    const collection = (await response.json()) as GeoJsonFeatureCollection;
    return (collection.features ?? []).flatMap((feature) => this.convertGeometryToPaths(feature.geometry));
  }

  private convertGeometryToPaths(geometry: GeoJsonGeometry | null | undefined): string[] {
    if (!geometry) {
      return [];
    }

    if (geometry.type === 'Polygon') {
      return [this.buildPolygonPath(geometry.coordinates)];
    }

    return geometry.coordinates.map((polygon) => this.buildPolygonPath(polygon));
  }

  private buildPolygonPath(polygon: GeoJsonPolygonCoordinates): string {
    return polygon
      .map((ring) => this.buildRingPath(ring))
      .filter((path) => path.length > 0)
      .join(' ');
  }

  private buildRingPath(ring: GeoJsonLinearRing): string {
    if (!ring.length) {
      return '';
    }

    const commands = ring.map(([longitude, latitude], index) => {
      const point = this.projectCoordinate({ latitude, longitude });
      const command = index === 0 ? 'M' : 'L';
      return `${command} ${point.x} ${point.y}`;
    });

    return `${commands.join(' ')} Z`;
  }

  private resolveMapCoordinates(stop: LaneStop, index: number, totalStops: number): { x: number; y: number } {
    const coordinate = this.resolveGeoCoordinate(stop) ?? this.interpolateGeoCoordinate(index, totalStops);
    return this.projectCoordinate(coordinate);
  }

  private formatDateTimeDisplay(date: Date): string {
    const months = ['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'];
    const d = date.getDate().toString().padStart(2, '0');
    const h = date.getHours().toString().padStart(2, '0');
    const m = date.getMinutes().toString().padStart(2, '0');
    return `${d} ${months[date.getMonth()]}, ${h}:${m}`;
  }

  private parseDurationHrs(text: string): number | null {
    if (!text) return null;
    const range = text.match(/(\d+\.?\d*)\s*[-–]\s*(\d+\.?\d*)/);
    if (range) return (parseFloat(range[1]) + parseFloat(range[2])) / 2;
    const single = text.match(/(\d+\.?\d*)/);
    return single ? parseFloat(single[1]) : null;
  }

  private buildMapPath(points: LaneMapPoint[]): string {
    if (!points.length) {
      return '';
    }

    return points.reduce((path, point, index) => {
      if (index === 0) {
        return `M ${point.x} ${point.y}`;
      }

      const previous = points[index - 1];
      const dx = point.x - previous.x;
      const dy = point.y - previous.y;
      const segDist = Math.sqrt(dx * dx + dy * dy);
      // Lift scales with segment length so short European hops don't arc into Scandinavia
      const distanceLift = Math.max(1.5, Math.min(16, segDist * 0.16));
      const controlX = Number(((previous.x + point.x) / 2).toFixed(2));
      const controlY = Number((Math.min(previous.y, point.y) - distanceLift).toFixed(2));
      return `${path} Q ${controlX} ${controlY} ${point.x} ${point.y}`;
    }, '');
  }

  private resolveGeoCoordinate(stop: LaneStop): GeoCoordinate | null {
    const normalized = `${stop.code} ${stop.name} ${stop.location} ${stop.facility}`.toLowerCase();
    const match = GEO_COORDINATE_LOOKUP.find((entry) =>
      entry.keywords.some((keyword) => normalized.includes(keyword)),
    );

    return match?.coordinate ?? null;
  }

  private interpolateGeoCoordinate(index: number, totalStops: number): GeoCoordinate {
    if (totalStops <= 1) {
      return { latitude: 50.8503, longitude: 4.3517 };
    }

    const stops = this.activeLaneStops();
    const startCoordinate = this.resolveGeoCoordinate(stops[0] ?? DEFAULT_LANE_STOPS[0]) ?? {
      latitude: 50.8503,
      longitude: 4.3517,
    };
    const destinationCoordinate =
      this.resolveGeoCoordinate(stops[totalStops - 1] ?? DEFAULT_LANE_STOPS[DEFAULT_LANE_STOPS.length - 1]) ?? {
        latitude: 33.9416,
        longitude: -118.4085,
      };
    const ratio = index / Math.max(1, totalStops - 1);

    return {
      latitude: Number(
        (startCoordinate.latitude + (destinationCoordinate.latitude - startCoordinate.latitude) * ratio).toFixed(4),
      ),
      longitude: Number(
        (
          startCoordinate.longitude +
          (destinationCoordinate.longitude - startCoordinate.longitude) * ratio
        ).toFixed(4),
      ),
    };
  }

  private projectCoordinate(coordinate: GeoCoordinate): { x: number; y: number } {
    const x = ((coordinate.longitude + 180) / 360) * MAP_VIEWBOX_WIDTH;
    const y = ((90 - coordinate.latitude) / 180) * MAP_VIEWBOX_HEIGHT;

    return {
      x: Number(x.toFixed(2)),
      y: Number(y.toFixed(2)),
    };
  }

  private deferMapFocus(sectionId: string): void {
    if (typeof window === 'undefined') {
      return;
    }

    window.setTimeout(() => this.scrollToMapSection(sectionId), 120);
  }

  private scrollToMapSection(sectionId: string): void {
    if (typeof document === 'undefined') {
      return;
    }

    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  private syncSectionFromRoute(): void {
    let currentRoute: ActivatedRoute = this.route;
    while (currentRoute.firstChild) {
      currentRoute = currentRoute.firstChild;
    }

    const rawSection = currentRoute.snapshot.data['section'];
    const section: SectionKey =
      rawSection === 'auth' ||
      rawSection === 'lane-builder' ||
      rawSection === 'lane-editor' ||
      rawSection === 'all-lanes' ||
      rawSection === 'analysis' ||
      rawSection === 'lane-overview'
        ? rawSection
        : 'auth';

    const hasSession = this.hasPortalSession();

    if (section === 'auth') {
      this.activeSection.set('auth');
      if (hasSession) {
        void this.router.navigate(['lane-builder']);
      }
      return;
    }

    if (!hasSession) {
      this.activeSection.set('auth');
      void this.router.navigate(['auth']);
      return;
    }

    this.activeSection.set(section);
  }

  private loadStoredState(): void {
    const storage = this.getStorage();
    if (!storage) {
      return;
    }

    const storedRouteConfig = this.parseStoredValue<RouteConfig>(
      storage.getItem(ROUTE_CONFIG_STORAGE_KEY),
    );
    if (storedRouteConfig) {
      this.routeConfig = {
        ...DEFAULT_ROUTE_CONFIG,
        ...storedRouteConfig,
      };
    }

    const storedStops = this.parseStoredValue<LaneStop[]>(storage.getItem(LANE_STORAGE_KEY));
    if (storedStops?.length) {
      this.laneStops.set(this.hydrateStoredLaneStops(storedStops));
    }

    const storedCustomLanes = this.parseStoredValue<LaneVariant[]>(storage.getItem(CUSTOM_LANE_STORAGE_KEY));
    if (storedCustomLanes?.length) {
      this.customLanes.set(
        storedCustomLanes.map((lane) => ({
          ...lane,
          isCustom: true,
          stops: cloneLaneStops(lane.stops),
        })),
      );
    }

    const storedCustomGroups = this.parseStoredValue<CustomGroup[]>(storage.getItem(CUSTOM_GROUPS_STORAGE_KEY));
    if (storedCustomGroups?.length) {
      this.customGroups.set(storedCustomGroups);
    }

    const storedReports = this.parseStoredValue<ReportRow[]>(storage.getItem(REPORT_STORAGE_KEY));
    if (storedReports?.length) {
      this.reportRows.set(storedReports);
    }

    const storedActiveLane = this.parseStoredValue<LaneVariantId>(storage.getItem(ACTIVE_LANE_STORAGE_KEY));
    if (storedActiveLane) {
      this.activeLaneId.set(storedActiveLane);
    }

    const storedPropOverrides = this.parseStoredValue<Record<LaneVariantId, { label?: string; priority?: string; laneStatus?: string; summary?: string }>>(storage.getItem(LANE_PROPERTY_OVERRIDES_KEY));
    if (storedPropOverrides) {
      this.lanePropertyOverrides.set(storedPropOverrides);
    }

    const storedCustomBuiltinStops = this.parseStoredValue<Record<LaneVariantId, LaneStop[]>>(storage.getItem(CUSTOM_BUILTIN_STOPS_KEY));
    if (storedCustomBuiltinStops) {
      this.customBuiltinStops.set(storedCustomBuiltinStops);
    }
  }

  private parseStoredValue<T>(rawValue: string | null): T | null {
    if (!rawValue) {
      return null;
    }

    try {
      return JSON.parse(rawValue) as T;
    } catch {
      return null;
    }
  }

  private hydrateStoredLaneStops(storedStops: LaneStop[]): LaneStop[] {
    const seededStops = new Map(DEFAULT_LANE_STOPS.map((stop) => [stop.id, cloneLaneStops([stop])[0]]));
    const seededIds = new Set(seededStops.keys());

    const mergedSeededStops = DEFAULT_LANE_STOPS.map((defaultStop) => {
      const storedStop = storedStops.find((stop) => stop.id === defaultStop.id);
      return storedStop
        ? {
            ...storedStop,
            ...seededStops.get(defaultStop.id),
            location: storedStop.location,
            name: storedStop.name,
            summary: storedStop.summary,
            temperature:
              defaultStop.id === 1 || defaultStop.id === 4 ? storedStop.temperature : seededStops.get(defaultStop.id)?.temperature ?? storedStop.temperature,
          }
        : cloneLaneStops([defaultStop])[0];
    });

    const customStoredStops = storedStops
      .filter((stop) => !seededIds.has(stop.id))
      .map((stop) => ({
        ...stop,
        planItems: stop.planItems.map((item) => ({ ...item })),
      }));

    return [...mergedSeededStops, ...customStoredStops];
  }

  private persistState(): void {
    const storage = this.getStorage();
    if (!storage) {
      return;
    }

    storage.setItem(ROUTE_CONFIG_STORAGE_KEY, JSON.stringify(this.routeConfig));
    storage.setItem(LANE_STORAGE_KEY, JSON.stringify(this.laneStops()));
    storage.setItem(CUSTOM_LANE_STORAGE_KEY, JSON.stringify(this.customLanes()));
    storage.setItem(CUSTOM_GROUPS_STORAGE_KEY, JSON.stringify(this.customGroups()));
    storage.setItem(REPORT_STORAGE_KEY, JSON.stringify(this.reportRows()));
    storage.setItem(ACTIVE_LANE_STORAGE_KEY, JSON.stringify(this.activeLaneId()));
    storage.setItem(LANE_PROPERTY_OVERRIDES_KEY, JSON.stringify(this.lanePropertyOverrides()));
    storage.setItem(CUSTOM_BUILTIN_STOPS_KEY, JSON.stringify(this.customBuiltinStops()));
  }

  private persistPortalSession(): void {
    const storage = this.getStorage();
    if (!storage) {
      return;
    }

    storage.setItem(
      SESSION_STORAGE_KEY,
      JSON.stringify({
        email: this.authForm.email.trim(),
        remember: this.authForm.remember,
      }),
    );
  }

  private clearPortalSession(): void {
    const storage = this.getStorage();
    if (!storage) {
      return;
    }

    storage.removeItem(SESSION_STORAGE_KEY);
  }

  private hasPortalSession(): boolean {
    const storage = this.getStorage();
    if (!storage) {
      return false;
    }

    return Boolean(this.parseStoredValue(storage.getItem(SESSION_STORAGE_KEY)));
  }

  private getStorage(): Storage | null {
    if (typeof window === 'undefined' || !window.localStorage) {
      return null;
    }

    return window.localStorage;
  }

  private nextLaneStopId(): number {
    const customBuiltinMax = Object.values(this.customBuiltinStops())
      .flatMap((stops) => stops.map((s) => s.id))
      .reduce((max, id) => Math.max(max, id), 0);
    return Math.max(this.laneStops().reduce((max, stop) => Math.max(max, stop.id), 0), customBuiltinMax) + 1;
  }

  private nextReportId(): number {
    return this.reportRows().reduce((max, row) => Math.max(max, row.id), 0) + 1;
  }

  private nextStopSeed(offset: number): number {
    const customStopIds = this.customLanes().flatMap((lane) => lane.stops.map((stop) => stop.id));
    const baseMax = [...this.laneStops().map((stop) => stop.id), ...customStopIds].reduce(
      (max, id) => Math.max(max, id),
      0,
    );
    return baseMax + offset;
  }

  private createLaneStopDraft(stop?: LaneStop): LaneStopDraft {
    return {
      code: stop?.code ?? '',
      name: stop?.name ?? '',
      location: stop?.location ?? '',
      type: stop?.type ?? '',
      temperature: stop?.temperature ?? this.routeConfig.temperature,
      complianceStatus: stop?.complianceStatus ?? '',
      riskTag: stop?.riskTag ?? 'Risk Moderate',
      leadTime: stop?.leadTime ?? '',
      laneLabel: stop?.laneLabel ?? '',
      facility: stop?.facility ?? '',
      reliability: stop?.reliability ?? '',
      summary: stop?.summary ?? '',
      planNotes:
        stop?.planItems.map((item) => `${item.label}: ${item.detail}`).join('\n') ??
        'Plan A - Standard handling: Operator: TBD   Mode: Transit Hub',
    };
  }

  private createReportDraft(row?: ReportRow): ReportDraft {
    return {
      name: row?.name ?? '',
      owner: row?.owner ?? '',
      status: row?.status ?? 'Draft',
      variance: row?.variance ?? 'Low',
      updatedOn: row?.updatedOn ?? this.todayIso(),
    };
  }

  private createLaneDraft(): LaneDraft {
    return {
      label: '',
      viaCode: '',
      viaName: '',
      viaLocation: '',
      transportMode: 'Air Hub',
      checkpointTemperature: this.routeConfig.temperature,
      checkpointCertification: '',
      facility: '',
      duration: '',
      score: '',
      summary: '',
      riskTag: 'Risk Low',
      shipmentId: '',
      priority: 'Normal',
      laneStatus: 'Active',
    };
  }

  private buildPlanItemsFromDraft(draft: LaneStopDraft): PlanItem[] {
    const lines = draft.planNotes
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter(Boolean);

    if (!lines.length) {
      return [
        {
          label: 'Manual follow-up',
          detail: draft.summary.trim() || 'Action items to be defined.',
          status: 'Open',
          tone: this.inferRiskTone(draft.riskTag),
        },
      ];
    }

    return lines.map((line) => {
      const [rawLabel, ...rawDetailParts] = line.split(':');
      const label = rawLabel.trim() || 'Action';
      const detail = rawDetailParts.join(':').trim() || draft.summary.trim() || 'Review details required.';

      return {
        label,
        detail,
        status: this.inferRiskTone(draft.riskTag) === 'positive' ? 'Low' : 'Moderate',
        tone: this.inferRiskTone(draft.riskTag),
      };
    });
  }

  private extractPlanItemValue(detail: string, fieldNames: readonly string[]): string | null {
    for (const fieldName of fieldNames) {
      const matcher = new RegExp(`${fieldName}:\\s*(.*?)(?=\\s{2,}[A-Za-z][A-Za-z ()/+.-]*:|$)`, 'i');
      const match = detail.match(matcher);
      if (match?.[1]?.trim()) {
        return match[1].trim();
      }
    }

    return null;
  }

  private inferRiskTone(riskTag: string): RiskTone {
    const normalized = riskTag.trim().toLowerCase();
    if (normalized.includes('critical') || normalized.includes('high') || normalized.includes('block')) {
      return 'negative';
    }
    if (normalized.includes('moderate') || normalized.includes('monitor') || normalized.includes('watch') || normalized.includes('delay')) {
      return 'warning';
    }
    if (normalized.includes('ready') || normalized.includes('stable') || normalized.includes('low')) {
      return 'positive';
    }
    return 'neutral';
  }

  private inferVarianceTone(variance: string): RiskTone {
    const normalized = variance.trim().toLowerCase();
    if (normalized.includes('critical') || normalized.includes('high')) {
      return 'negative';
    }
    if (normalized.includes('medium') || normalized.includes('moderate') || normalized.startsWith('-')) {
      return 'warning';
    }
    if (normalized.includes('low') || normalized.includes('mitigated') || normalized.startsWith('+')) {
      return 'positive';
    }
    return 'neutral';
  }

  private formatDateLabel(rawValue: string): string {
    const value = new Date(rawValue);
    if (Number.isNaN(value.getTime())) {
      return rawValue;
    }

    return value.toLocaleDateString('en-US', {
      month: 'short',
      day: '2-digit',
      year: 'numeric',
    });
  }

  private todayIso(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private buildChartPath(values: number[]): string {
    const width = 100;
    const height = 42;
    const max = Math.max(...values);
    const min = Math.min(...values);
    const range = Math.max(max - min, 1);
    const step = width / Math.max(values.length - 1, 1);

    return values
      .map((value, index) => {
        const x = Number((index * step).toFixed(2));
        const y = Number((height - ((value - min) / range) * height).toFixed(2));
        return `${index === 0 ? 'M' : 'L'} ${x} ${y}`;
      })
      .join(' ');
  }

  private buildAreaPath(values: number[]): string {
    const width = 100;
    const height = 42;
    const max = Math.max(...values);
    const min = Math.min(...values);
    const range = Math.max(max - min, 1);
    const step = width / Math.max(values.length - 1, 1);
    const points = values.map((value, index) => {
      const x = Number((index * step).toFixed(2));
      const y = Number((height - ((value - min) / range) * height).toFixed(2));
      return `${x} ${y}`;
    });

    return `M 0 ${height} L ${points.join(' L ')} L ${width} ${height} Z`;
  }

  private buildScheduleEntries(stops: LaneStop[]): ScheduleEvent[] {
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
        timestamp: eventTime.toLocaleString('en-US', {
          month: 'short',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          hour12: false,
        }),
      };
    });
  }

  private downloadFile(fileName: string, content: string, mimeType: string): void {
    if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
      return;
    }

    const blob = new Blob([content], { type: mimeType });
    const blobUrl = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = blobUrl;
    link.download = fileName;
    link.click();
    URL.revokeObjectURL(blobUrl);
  }

  private buildFileDateStamp(): string {
    return new Date().toISOString().slice(0, 10);
  }

  private showToast(message: string, tone: ToastTone): void {
    this.toast.set({ message, tone });
    if (this.toastHandle) {
      clearTimeout(this.toastHandle);
    }

    this.toastHandle = setTimeout(() => this.toast.set(null), 2600);
  }
}