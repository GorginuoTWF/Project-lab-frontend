import { Injectable, signal } from '@angular/core';
import { LOGISTICS_LOCATIONS, MAP_VIEWBOX_HEIGHT, MAP_VIEWBOX_WIDTH, GEO_COORDINATE_LOOKUP } from './demo-data';
import {
  GeoCoordinate,
  GeoJsonFeatureCollection,
  GeoJsonGeometry,
  GeoJsonLinearRing,
  GeoJsonPolygonCoordinates,
  LaneMapPoint,
  LaneStop,
} from './models';

const WORLD_LAND_ASSET_PATH = '/world-land.geojson';
const WORLD_COUNTRY_ASSET_PATH = '/world-countries.geojson';

/** Projects a lat/lon coordinate onto the map's fixed 360×220 viewBox. */
export function projectCoordinate(coordinate: GeoCoordinate): { x: number; y: number } {
  const x = ((coordinate.longitude + 180) / 360) * MAP_VIEWBOX_WIDTH;
  const y = ((90 - coordinate.latitude) / 180) * MAP_VIEWBOX_HEIGHT;
  return { x: Number(x.toFixed(2)), y: Number(y.toFixed(2)) };
}

/**
 * Looks up a known coordinate for a stop. Tries an exact code match against
 * LOGISTICS_LOCATIONS first — this is the same catalog the builder's site
 * picker assigns `stop.code` from (see lane-workspace.store.ts's
 * `originCode`/`cpCode`/`destCode`), so it is exact and unambiguous rather
 * than a substring guess. GEO_COORDINATE_LOOKUP's keyword table is a
 * fallback for demo-fixture stops whose codes (e.g. 'bru-wh', 'jfk-hub')
 * are facility-level identifiers with no LOGISTICS_LOCATIONS entry at all.
 */
export function resolveGeoCoordinate(stop: LaneStop): GeoCoordinate | null {
  const codeMatch = LOGISTICS_LOCATIONS.find((location) => location.code.toLowerCase() === stop.code.toLowerCase());
  if (codeMatch) {
    return { latitude: codeMatch.lat, longitude: codeMatch.lon };
  }
  const normalized = `${stop.code} ${stop.name} ${stop.location} ${stop.facility}`.toLowerCase();
  const match = GEO_COORDINATE_LOOKUP.find((entry) => entry.keywords.some((keyword) => normalized.includes(keyword)));
  return match?.coordinate ?? null;
}

/** Falls back to interpolating a position along the origin→destination line when a stop has no known coordinate. */
export function interpolateGeoCoordinate(
  index: number,
  totalStops: number,
  startCoordinate: GeoCoordinate,
  destinationCoordinate: GeoCoordinate,
): GeoCoordinate {
  if (totalStops <= 1) return startCoordinate;
  const ratio = index / Math.max(1, totalStops - 1);
  return {
    latitude: Number((startCoordinate.latitude + (destinationCoordinate.latitude - startCoordinate.latitude) * ratio).toFixed(4)),
    longitude: Number((startCoordinate.longitude + (destinationCoordinate.longitude - startCoordinate.longitude) * ratio).toFixed(4)),
  };
}

/** The quadratic control point for the arc between two consecutive map points — shared by buildMapPath and buildMapPathSegments so both draw identical curves. */
function quadraticControlPoint(previous: LaneMapPoint, point: LaneMapPoint): { x: number; y: number } {
  const dx = point.x - previous.x;
  const dy = point.y - previous.y;
  const segDist = Math.sqrt(dx * dx + dy * dy);
  // Lift scales with segment length so short European hops don't arc into Scandinavia.
  const distanceLift = Math.max(1.5, Math.min(16, segDist * 0.16));
  return {
    x: Number(((previous.x + point.x) / 2).toFixed(2)),
    y: Number((Math.min(previous.y, point.y) - distanceLift).toFixed(2)),
  };
}

/** Builds a smooth SVG path (quadratic curves that arc away from the shorter of the two endpoints) through a list of map points. */
export function buildMapPath(points: LaneMapPoint[]): string {
  if (!points.length) return '';
  return points.reduce((path, point, index) => {
    if (index === 0) return `M ${point.x} ${point.y}`;
    const control = quadraticControlPoint(points[index - 1], point);
    return `${path} Q ${control.x} ${control.y} ${point.x} ${point.y}`;
  }, '');
}

export interface MapPathSegment {
  d: string;
  fromIndex: number;
  toIndex: number;
}

/**
 * Same curve as buildMapPath, but as one independent path string per
 * consecutive stop pair instead of a single combined path — needed so each
 * leg can carry its own transport-mode styling and hover tooltip (Блок 1)
 * instead of the whole route rendering as one uniform-colored line.
 */
export function buildMapPathSegments(points: LaneMapPoint[]): MapPathSegment[] {
  const segments: MapPathSegment[] = [];
  for (let i = 1; i < points.length; i++) {
    const previous = points[i - 1];
    const point = points[i];
    const control = quadraticControlPoint(previous, point);
    segments.push({
      d: `M ${previous.x} ${previous.y} Q ${control.x} ${control.y} ${point.x} ${point.y}`,
      fromIndex: i - 1,
      toIndex: i,
    });
  }
  return segments;
}

function buildRingPath(ring: GeoJsonLinearRing): string {
  if (!ring.length) return '';
  const commands = ring.map(([longitude, latitude], index) => {
    const point = projectCoordinate({ latitude, longitude });
    return `${index === 0 ? 'M' : 'L'} ${point.x} ${point.y}`;
  });
  return `${commands.join(' ')} Z`;
}

function buildPolygonPath(polygon: GeoJsonPolygonCoordinates): string {
  return polygon.map((ring) => buildRingPath(ring)).filter((path) => path.length > 0).join(' ');
}

function convertGeometryToPaths(geometry: GeoJsonGeometry | null | undefined): string[] {
  if (!geometry) return [];
  if (geometry.type === 'Polygon') return [buildPolygonPath(geometry.coordinates)];
  return geometry.coordinates.map((polygon) => buildPolygonPath(polygon));
}

/**
 * Loads and caches the world land/country outlines as SVG paths, once for the
 * whole app (every SupplyChainMapComponent instance shares the same signals
 * instead of each re-fetching and re-parsing the geojson files).
 */
@Injectable({ providedIn: 'root' })
export class MapGeometryService {
  readonly landPaths = signal<string[]>([]);
  readonly countryPaths = signal<string[]>([]);
  private loadStarted = false;

  /** Kicks off the (one-time) geojson fetch. Safe to call from every map instance. */
  ensureLoaded(): void {
    if (this.loadStarted || typeof window === 'undefined' || typeof fetch !== 'function') {
      return;
    }
    this.loadStarted = true;
    void this.load();
  }

  private async load(): Promise<void> {
    try {
      const [land, country] = await Promise.all([
        this.fetchGeoJsonPaths(WORLD_LAND_ASSET_PATH),
        this.fetchGeoJsonPaths(WORLD_COUNTRY_ASSET_PATH),
      ]);
      this.landPaths.set(land);
      this.countryPaths.set(country);
    } catch (err) {
      console.error('Failed to load world map geometry', err);
      this.landPaths.set([]);
      this.countryPaths.set([]);
    }
  }

  private async fetchGeoJsonPaths(assetPath: string): Promise<string[]> {
    const response = await fetch(assetPath);
    if (!response.ok) {
      throw new Error(`Unable to load map asset: ${assetPath}`);
    }
    const collection = (await response.json()) as GeoJsonFeatureCollection;
    return (collection.features ?? []).flatMap((feature) => convertGeometryToPaths(feature.geometry));
  }
}
