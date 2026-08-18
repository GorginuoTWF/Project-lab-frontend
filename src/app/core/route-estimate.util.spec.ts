import { GeoCoordinate, LaneStop, LogisticsLocation } from './models';
import {
  ROUTE_ESTIMATE_CONSTANTS,
  checkLegPlausibility,
  estimateRoute,
  estimateRouteFromLocations,
  formatEstimatedDistanceKm,
  formatEstimatedDurationHours,
  haversineDistanceKm,
  speedForModeKmh,
} from './route-estimate.util';

function makeLocation(overrides: Partial<LogisticsLocation> = {}): LogisticsLocation {
  return {
    city: 'Brussels',
    country: 'Belgium',
    region: 'Europe',
    code: 'BRU',
    lat: 50.901,
    lon: 4.4844,
    searchTerms: ['brussels'],
    ...overrides,
  };
}

function makeStop(overrides: Partial<LaneStop> = {}): LaneStop {
  return {
    id: 1,
    code: 'BRU-AIR',
    name: 'Brussels Airport',
    location: 'Zaventem, Belgium',
    type: 'Air Hub',
    temperature: 'Cold Room',
    complianceStatus: 'GDP Certified',
    riskTag: 'Risk Low',
    riskTone: 'positive',
    leadTime: '8 Hours',
    laneLabel: 'Origin',
    facility: 'Lufthansa Cargo',
    summary: 'Origin facility',
    planItems: [],
    ...overrides,
  };
}

// A location with no keyword match in GEO_COORDINATE_LOOKUP at all.
function makeUnresolvableStop(overrides: Partial<LaneStop> = {}): LaneStop {
  return makeStop({
    id: 999,
    code: 'ZZZ-NOWHERE',
    name: 'Nowhereville Depot',
    location: 'Nowhereville',
    facility: 'Unlisted Facility',
    ...overrides,
  });
}

describe('haversineDistanceKm', () => {
  it('returns 0 for identical points', () => {
    expect(haversineDistanceKm({ latitude: 50.9, longitude: 4.48 }, { latitude: 50.9, longitude: 4.48 })).toBe(0);
  });

  it('returns a plausible distance for Brussels -> JFK (a real ~5900 km great-circle hop)', () => {
    const brussels = { latitude: 50.901, longitude: 4.4844 };
    const jfk = { latitude: 40.6413, longitude: -73.7781 };
    const km = haversineDistanceKm(brussels, jfk);
    expect(km).toBeGreaterThan(5800);
    expect(km).toBeLessThan(6000);
  });
});

describe('speedForModeKmh', () => {
  it('maps known transport modes to their documented constant', () => {
    expect(speedForModeKmh('Air Hub')).toBe(ROUTE_ESTIMATE_CONSTANTS.AIR_SPEED_KMH);
    expect(speedForModeKmh('Ground/Reefer')).toBe(ROUTE_ESTIMATE_CONSTANTS.GROUND_SPEED_KMH);
    expect(speedForModeKmh('Rail Transport')).toBe(ROUTE_ESTIMATE_CONSTANTS.RAIL_SPEED_KMH);
    expect(speedForModeKmh('Sea Freight')).toBe(ROUTE_ESTIMATE_CONSTANTS.SEA_SPEED_KMH);
    expect(speedForModeKmh('Final Mile Van')).toBe(ROUTE_ESTIMATE_CONSTANTS.FINAL_MILE_SPEED_KMH);
    expect(speedForModeKmh('Warehouse Transfer')).toBe(ROUTE_ESTIMATE_CONSTANTS.WAREHOUSE_TRANSFER_SPEED_KMH);
  });

  it('falls back to the default speed for an unrecognized mode', () => {
    expect(speedForModeKmh('Teleportation')).toBe(ROUTE_ESTIMATE_CONSTANTS.DEFAULT_SPEED_KMH);
    expect(speedForModeKmh('')).toBe(ROUTE_ESTIMATE_CONSTANTS.DEFAULT_SPEED_KMH);
  });
});

describe('estimateRoute', () => {
  it('handles zero stops without dividing by zero or throwing', () => {
    const result = estimateRoute([]);
    expect(result).toEqual({
      totalStops: 0,
      transferCount: 0,
      stopsWithoutCoordinates: 0,
      isComplete: true,
      totalDistanceKm: 0,
      estimatedTransitHours: 0,
    });
  });

  it('handles a single stop: no segments, but handling time still applies', () => {
    const result = estimateRoute([makeStop()]);
    expect(result.totalStops).toBe(1);
    expect(result.transferCount).toBe(0);
    expect(result.isComplete).toBe(true);
    expect(result.totalDistanceKm).toBe(0);
    expect(result.estimatedTransitHours).toBe(ROUTE_ESTIMATE_CONSTANTS.HANDLING_TIME_HOURS_PER_STOP);
  });

  it('computes distance and transit time across a fully-resolved multi-stop route', () => {
    const stops = [
      makeStop({ id: 1, code: 'BRU-AIR', location: 'Zaventem, Belgium', type: 'Air Hub' }),
      makeStop({ id: 2, code: 'JFK-HUB', name: 'JFK International Airport', location: 'New York, USA', type: 'Air Hub' }),
    ];
    const result = estimateRoute(stops);

    expect(result.isComplete).toBe(true);
    expect(result.stopsWithoutCoordinates).toBe(0);
    expect(result.totalDistanceKm).toBeGreaterThan(5800);
    expect(result.totalDistanceKm).toBeLessThan(6000);

    const expectedMovementHours = result.totalDistanceKm / ROUTE_ESTIMATE_CONSTANTS.AIR_SPEED_KMH;
    const expectedHandlingHours = 2 * ROUTE_ESTIMATE_CONSTANTS.HANDLING_TIME_HOURS_PER_STOP;
    expect(result.estimatedTransitHours).toBeCloseTo(expectedMovementHours + expectedHandlingHours, 5);
  });

  it('counts a transfer only where the transport mode actually changes between consecutive stops', () => {
    const stops = [
      makeStop({ id: 1, type: 'Air Hub' }),
      makeStop({ id: 2, type: 'Air Hub' }),
      makeStop({ id: 3, type: 'Ground/Reefer' }),
      makeStop({ id: 4, type: 'Final Mile Van' }),
    ];
    expect(estimateRoute(stops).transferCount).toBe(2);
  });

  it('never substitutes zero for a stop with no resolvable coordinate — excludes the segment and flags incompleteness instead', () => {
    const known = makeStop({ id: 1, code: 'BRU-AIR', location: 'Zaventem, Belgium' });
    const unknown = makeUnresolvableStop({ id: 2 });
    const result = estimateRoute([known, unknown]);

    expect(result.isComplete).toBe(false);
    expect(result.stopsWithoutCoordinates).toBe(1);
    // No segment resolved at all (the only pair has one missing endpoint),
    // so distance contribution is 0 — but isComplete=false is what tells a
    // caller this 0 means "couldn't compute", not "confirmed zero-distance".
    expect(result.totalDistanceKm).toBe(0);
    // Handling time never depends on coordinates, so it's still counted in full.
    expect(result.estimatedTransitHours).toBe(2 * ROUTE_ESTIMATE_CONSTANTS.HANDLING_TIME_HOURS_PER_STOP);
  });

  it('counts a repeated unresolvable stop once per position in the sequence, not once per unique record', () => {
    // Two distinct positions in the route (index 1 and index 2) both fail
    // to resolve — even though they happen to share the same underlying
    // stop data, they're two separate legs of the journey and both are
    // genuinely missing from the estimate.
    const known = makeStop({ id: 1, code: 'BRU-AIR', location: 'Zaventem, Belgium' });
    const unknownMiddle = makeUnresolvableStop({ id: 2 });
    const result = estimateRoute([known, unknownMiddle, unknownMiddle]);
    expect(result.stopsWithoutCoordinates).toBe(2);
  });

  it('counts the same unresolvable position only once even though it borders two missing segments', () => {
    const unknownA = makeUnresolvableStop({ id: 1 });
    const unknownB = makeUnresolvableStop({ id: 2 });
    const unknownC = makeUnresolvableStop({ id: 3 });
    const result = estimateRoute([unknownA, unknownB, unknownC]);
    // 3 positions, not 4 (which double-counting the middle stop's two
    // adjacent failed segments would produce).
    expect(result.stopsWithoutCoordinates).toBe(3);
  });

  it('still resolves the segments it can when only one stop out of several is missing a coordinate', () => {
    const stops = [
      makeStop({ id: 1, code: 'BRU-AIR', location: 'Zaventem, Belgium' }),
      makeUnresolvableStop({ id: 2 }),
      makeStop({ id: 3, code: 'JFK-HUB', name: 'JFK International Airport', location: 'New York, USA' }),
    ];
    const result = estimateRoute(stops);
    expect(result.isComplete).toBe(false);
    expect(result.stopsWithoutCoordinates).toBe(1);
    // Both segments touch the unresolvable middle stop, so neither resolves.
    expect(result.totalDistanceKm).toBe(0);
  });
});

describe('estimateRouteFromLocations (Lane Builder draft: origin/checkpoints/destination)', () => {
  it('computes distance directly from LogisticsLocation lat/lon, no keyword matching involved', () => {
    const jfk = makeLocation({ city: 'New York', code: 'JFK', lat: 40.6413, lon: -73.7781 });
    const locations = [makeLocation(), jfk]; // Brussels -> JFK
    const result = estimateRouteFromLocations(locations, ['Air Hub']);

    expect(result.isComplete).toBe(true);
    expect(result.totalDistanceKm).toBeGreaterThan(5800);
    expect(result.totalDistanceKm).toBeLessThan(6000);
  });

  it('treats a null location (typed but not picked from the autocomplete) as missing, not zero', () => {
    const locations = [makeLocation(), null];
    const result = estimateRouteFromLocations(locations, ['Air Hub']);

    expect(result.isComplete).toBe(false);
    expect(result.stopsWithoutCoordinates).toBe(1);
    expect(result.totalDistanceKm).toBe(0);
  });

  it('counts a transfer wherever consecutive BuilderSegment.transportMode values differ', () => {
    const locations = [makeLocation(), makeLocation(), makeLocation(), makeLocation()];
    const result = estimateRouteFromLocations(locations, ['Air Hub', 'Air Hub', 'Ground/Reefer']);
    expect(result.transferCount).toBe(1);
  });
});

describe('formatEstimatedDistanceKm', () => {
  it('rounds to the nearest 10 km and prefixes with a tilde', () => {
    expect(formatEstimatedDistanceKm(5896)).toBe('~5,900 km');
    expect(formatEstimatedDistanceKm(4)).toBe('~0 km');
  });
});

describe('formatEstimatedDurationHours', () => {
  it('rounds to whole hours only — never shows minutes', () => {
    expect(formatEstimatedDurationHours(14.62)).toBe('~15h');
    expect(formatEstimatedDurationHours(14.2)).toBe('~14h');
  });
});

describe('checkLegPlausibility', () => {
  const brussels: GeoCoordinate = { latitude: 50.901, longitude: 4.4844 };
  const boston: GeoCoordinate = { latitude: 42.3601, longitude: -71.0589 };
  const amsterdam: GeoCoordinate = { latitude: 52.3676, longitude: 4.9041 };

  it('flags an intercontinental Ground/Reefer leg with an hour-scale lead time', () => {
    const result = checkLegPlausibility(brussels, boston, 'Ground/Reefer', '4-5 Hours');
    expect(result.implausible).toBe(true);
    expect(result.reason).toContain('Road / Reefer Truck');
    expect(result.reason).toContain('4-5 Hours');
  });

  it('does not flag the same intercontinental distance by Air Hub', () => {
    const result = checkLegPlausibility(brussels, boston, 'Air Hub', '8-9 Hours');
    expect(result.implausible).toBe(false);
    expect(result.reason).toBeNull();
  });

  it('does not flag a short, plausible Ground/Reefer leg', () => {
    const result = checkLegPlausibility(brussels, amsterdam, 'Ground/Reefer', '4-5 Hours');
    expect(result.implausible).toBe(false);
  });

  it('does not flag an intercontinental Ground/Reefer leg whose lead time is not hour-scale (e.g. a day count)', () => {
    const result = checkLegPlausibility(brussels, boston, 'Ground/Reefer', '5 Days');
    expect(result.implausible).toBe(false);
  });

  it('does not flag when either endpoint has no resolvable coordinate', () => {
    expect(checkLegPlausibility(null, boston, 'Ground/Reefer', '4 Hours').implausible).toBe(false);
    expect(checkLegPlausibility(brussels, null, 'Ground/Reefer', '4 Hours').implausible).toBe(false);
  });
});
