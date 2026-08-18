// Pure, Angular-free whole-route estimate (Task 5): total great-circle
// distance, an estimated transit time, stop/transfer counts. Directly
// unit-testable without TestBed, same pattern as search.util.ts.
//
// This is deliberately NOT routing — see docs/ROUTE_ESTIMATE.md for the
// full write-up of what this does and does not account for (roads,
// borders, customs, real schedules). It exists to give a rough, honestly-
// labeled order-of-magnitude figure, not a routing engine's output.

import { GeoCoordinate, LaneStop, LogisticsLocation } from './models';
import { resolveGeoCoordinate } from './map-geometry.service';
import { getTransportModeLabel } from './lane-format.util';

// ── Constants (single source, each value's origin documented) ────────────
//
// None of these are measured from real carrier/fleet telemetry — this app
// has none. Every figure below is a commonly-cited rule-of-thumb for that
// mode's typical scheduled (not cruise/top) speed, chosen so the resulting
// estimate is defensible as "roughly the right order of magnitude", not
// precise. Keeping them all in one object (rather than scattered inline)
// is itself part of the honesty requirement — a reader auditing this
// feature should be able to see every assumption in one place.
export const ROUTE_ESTIMATE_CONSTANTS = {
  // Typical long-haul cargo flight block speed (door-to-door average,
  // including climb/descent/taxi — not cruise speed). Widely cited
  // aviation rule-of-thumb figure.
  AIR_SPEED_KMH: 700,
  // Long-haul road freight average accounting for rest breaks, traffic,
  // and border crossings on a multi-day haul (not highway top speed).
  GROUND_SPEED_KMH: 60,
  // Freight rail average scheduled speed (mixed intermodal service).
  RAIL_SPEED_KMH: 80,
  // ~18 knots — typical container-ship service (not maximum) speed.
  SEA_SPEED_KMH: 33,
  // Urban/suburban last-mile delivery van, including stops.
  FINAL_MILE_SPEED_KMH: 40,
  // Short intra-site or drayage move between adjacent facilities.
  WAREHOUSE_TRANSFER_SPEED_KMH: 20,
  // Fallback for a transport mode string this app doesn't recognize.
  DEFAULT_SPEED_KMH: 60,
  // Fixed dwell/processing time added per stop regardless of distance —
  // unloading, inspection, paperwork, reloading. One flat figure for every
  // stop (not mode- or facility-specific): this app has no real dwell-time
  // telemetry to differentiate them, and a single documented assumption is
  // more honest than several undocumented-looking specific ones.
  HANDLING_TIME_HOURS_PER_STOP: 3,
} as const;

/** Maps a LaneStop.type string (the same vocabulary lane-editor's transport-mode picker uses) to a speed. */
export function speedForModeKmh(mode: string): number {
  const normalized = (mode ?? '').toLowerCase();
  if (normalized.includes('air') || normalized.includes('charter')) return ROUTE_ESTIMATE_CONSTANTS.AIR_SPEED_KMH;
  if (normalized.includes('rail') || normalized.includes('train')) return ROUTE_ESTIMATE_CONSTANTS.RAIL_SPEED_KMH;
  if (normalized.includes('sea') || normalized.includes('ship')) return ROUTE_ESTIMATE_CONSTANTS.SEA_SPEED_KMH;
  if (normalized.includes('final mile') || normalized.includes('van') || normalized.includes('courier')) {
    return ROUTE_ESTIMATE_CONSTANTS.FINAL_MILE_SPEED_KMH;
  }
  if (normalized.includes('warehouse')) return ROUTE_ESTIMATE_CONSTANTS.WAREHOUSE_TRANSFER_SPEED_KMH;
  if (normalized.includes('ground') || normalized.includes('reefer')) return ROUTE_ESTIMATE_CONSTANTS.GROUND_SPEED_KMH;
  return ROUTE_ESTIMATE_CONSTANTS.DEFAULT_SPEED_KMH;
}

const EARTH_RADIUS_KM = 6371;

/** Great-circle (haversine) distance between two coordinates, in km. */
export function haversineDistanceKm(a: GeoCoordinate, b: GeoCoordinate): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLon = toRad(b.longitude - a.longitude);
  const lat1 = toRad(a.latitude);
  const lat2 = toRad(b.latitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export interface RouteEstimate {
  totalStops: number;
  // Number of points, walking the stop sequence in order, where the
  // transport mode (LaneStop.type) changes from one stop to the next —
  // e.g. Air Hub -> Ground/Reefer. Always computable; doesn't depend on
  // coordinates at all.
  transferCount: number;
  // Count of DISTINCT stops that participate in at least one segment
  // whose distance couldn't be computed because that stop has no
  // resolvable coordinate (see resolveGeoCoordinate). 0 when every
  // consecutive pair resolved.
  stopsWithoutCoordinates: number;
  // True iff every consecutive stop pair had both coordinates resolved —
  // i.e. totalDistanceKm/estimatedTransitHours reflect the WHOLE route,
  // not a partial sum. Callers must check this before displaying either
  // number, rather than trusting a non-null value alone.
  isComplete: boolean;
  // Sum of haversine distance across segments that resolved on both ends.
  // Never null — 0 for a 0/1-stop lane or when zero segments resolved —
  // but only trustworthy as "the whole route" when isComplete is true.
  totalDistanceKm: number;
  // Sum of (segment distance / mode speed) across resolved segments, plus
  // HANDLING_TIME_HOURS_PER_STOP for every stop (handling time doesn't
  // depend on coordinates, so it's always included in full). Same
  // completeness caveat as totalDistanceKm.
  estimatedTransitHours: number;
}

/**
 * Shared core: computes the whole-route estimate from a raw coordinate
 * sequence (one entry per stop, null where unresolved) plus one transport
 * mode per SEGMENT (length coordinates.length - 1, segmentModes[i] is the
 * mode used traveling from point i to point i+1). Both call sites below
 * adapt their own stop shape to this and delegate here, so the actual
 * arithmetic — and the missing-coordinate handling — exists in exactly
 * one place.
 */
export function estimateRouteFromCoordinates(
  coordinates: ReadonlyArray<GeoCoordinate | null>,
  segmentModes: ReadonlyArray<string>,
): RouteEstimate {
  const transferCount = segmentModes.reduce((count, mode, index) => {
    if (index === 0) return count;
    return mode !== segmentModes[index - 1] ? count + 1 : count;
  }, 0);

  const stopsWithoutCoordinates = new Set<number>();
  let totalDistanceKm = 0;
  let transitHoursFromMovement = 0;

  for (let i = 0; i < coordinates.length - 1; i++) {
    const from = coordinates[i];
    const to = coordinates[i + 1];
    if (!from || !to) {
      if (!from) stopsWithoutCoordinates.add(i);
      if (!to) stopsWithoutCoordinates.add(i + 1);
      continue;
    }
    const segmentKm = haversineDistanceKm(from, to);
    totalDistanceKm += segmentKm;
    transitHoursFromMovement += segmentKm / speedForModeKmh(segmentModes[i]);
  }

  const handlingHours = coordinates.length * ROUTE_ESTIMATE_CONSTANTS.HANDLING_TIME_HOURS_PER_STOP;

  return {
    totalStops: coordinates.length,
    transferCount,
    stopsWithoutCoordinates: stopsWithoutCoordinates.size,
    isComplete: stopsWithoutCoordinates.size === 0,
    totalDistanceKm,
    estimatedTransitHours: transitHoursFromMovement + handlingHours,
  };
}

/**
 * estimateRouteFromCoordinates adapted for a committed lane's LaneStop[]
 * (lane-overview.component.ts) — coordinates come from resolveGeoCoordinate
 * (keyword-matched, since a committed stop only carries free-text
 * code/name/location/facility, not a structured lat/lon), and the mode for
 * the segment arriving at stop i+1 is that stop's own `type` (the same
 * field lane-editor's transport-mode picker edits per stop).
 */
export function estimateRoute(stops: readonly LaneStop[]): RouteEstimate {
  const coordinates = stops.map((stop) => resolveGeoCoordinate(stop));
  const segmentModes = stops.slice(1).map((stop) => stop.type);
  return estimateRouteFromCoordinates(coordinates, segmentModes);
}

/**
 * estimateRouteFromCoordinates adapted for the Lane Builder's in-progress
 * draft (lane-builder.component.ts) — origin/checkpoints/destination
 * already carry a structured LogisticsLocation (lat/lon straight from the
 * catalog, no keyword matching needed) when picked from the autocomplete;
 * null means "typed but not picked from the list", which is exactly the
 * missing-coordinate case. segmentModes comes from BuilderSegment.transportMode,
 * one real per-leg value already tracked in builder state (builderSegments
 * grows/shrinks in lockstep with checkpoints — see addBuilderCheckpoint).
 */
export function estimateRouteFromLocations(
  locations: ReadonlyArray<LogisticsLocation | null>,
  segmentModes: ReadonlyArray<string>,
): RouteEstimate {
  const coordinates = locations.map((loc) => (loc ? { latitude: loc.lat, longitude: loc.lon } : null));
  return estimateRouteFromCoordinates(coordinates, segmentModes);
}

// Roughly the shortest plausible intercontinental hop (e.g. Western Europe
// to the US East Coast) — well below this, "long" road hauls are still
// physically possible within a country/continent, so flagging them as
// implausible would produce false positives.
const IMPLAUSIBLE_LEG_MIN_KM = 3000;

export interface LegPlausibility {
  implausible: boolean;
  // Non-null exactly when implausible is true — a human-readable reason
  // citing the actual numbers, for use directly in a UI warning or report,
  // never a bare boolean with no explanation of what's wrong.
  reason: string | null;
}

/**
 * Flags a leg whose transport mode and (coordinate-derived) distance can't
 * both be true at once — e.g. "Road Transportation" spanning an ocean.
 * Deliberately narrow: only fires on the one unambiguous case this app can
 * detect from data it already has (mode text + great-circle distance +
 * whether lead time is expressed in hours at all), not a general "does this
 * lead time look right for this distance" estimator — that would need the
 * same speed-table honesty disclaimers as estimateRoute, for a check whose
 * whole point is to be trustworthy without extra caveats.
 */
export function checkLegPlausibility(
  from: GeoCoordinate | null,
  to: GeoCoordinate | null,
  mode: string,
  leadTime: string,
): LegPlausibility {
  if (!from || !to) return { implausible: false, reason: null };
  // Same keyword match lane-format.util.ts's getTransportModeIconType/
  // getTransportModeLabel use for this mode family — 'Ground/Reefer' is
  // this app's actual type string; there is no literal "Road" value, so
  // matching only that word (as the bug report's own wording suggested)
  // would silently never fire on real data.
  const normalizedMode = (mode ?? '').toLowerCase();
  const isRoad = normalizedMode.includes('ground') || normalizedMode.includes('reefer');
  const isHourScaleLeadTime = /hour/i.test(leadTime ?? '');
  if (!isRoad || !isHourScaleLeadTime) return { implausible: false, reason: null };

  const distanceKm = haversineDistanceKm(from, to);
  if (distanceKm < IMPLAUSIBLE_LEG_MIN_KM) return { implausible: false, reason: null };

  return {
    implausible: true,
    reason: `${formatEstimatedDistanceKm(distanceKm)} by ${getTransportModeLabel(mode)} in "${leadTime}" is not physically possible — no road connects this leg.`,
  };
}

/** Rounds to the nearest 10 km — a great-circle estimate has no business claiming meter precision. */
export function formatEstimatedDistanceKm(km: number): string {
  const rounded = Math.round(km / 10) * 10;
  return `~${rounded.toLocaleString('en-US')} km`;
}

/** Whole hours only — "~15h", never "14h 37m" (this is an estimate, not a schedule). */
export function formatEstimatedDurationHours(hours: number): string {
  return `~${Math.round(hours)}h`;
}
