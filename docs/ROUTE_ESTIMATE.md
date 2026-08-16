# Whole-route estimate

Implemented in `src/app/core/route-estimate.util.ts` (pure functions, no Angular DI,
directly unit-tested in `route-estimate.util.spec.ts`) and surfaced in `lane-builder`
(the in-progress draft) and `lane-overview` (a committed lane).

## This is NOT routing

Every number this feature shows is a rough, straight-line order-of-magnitude estimate.
It does **not**:

- account for actual roads, sea lanes, or flight paths (only the great-circle distance
  between two points),
- account for borders, customs, or any regulatory dwell time beyond the one flat
  per-stop handling figure below,
- use any live schedule, carrier timetable, or real-time tracking data — this app has
  none of that,
- guarantee the transport-mode-to-speed mapping matches what a specific carrier
  actually runs.

It exists to give a plausible ballpark figure for planning purposes, not a routing
engine's output. Every place it's shown in the UI is explicitly labeled "Estimate" (or
carries a `~` prefix on the number itself) and has a tooltip restating this.

## Method

1. **Distance.** For each consecutive pair of stops, resolve both to a `{latitude,
   longitude}` coordinate and compute the great-circle (haversine) distance between
   them. Segment distances are summed into a total. A stop that can't be resolved to a
   coordinate excludes that segment from the sum entirely — see "Missing coordinates"
   below; the segment is never treated as zero-distance.

   Two different coordinate sources are used, depending on where the estimate runs:
   - **Lane Builder** (`estimateRouteFromLocations`): origin/checkpoints/destination
     are picked from an autocomplete backed by a curated `LogisticsLocation` catalog
     (`demo-data.ts`), which already carries a real `lat`/`lon` — no matching involved.
   - **Lane Overview** (`estimateRoute`): a committed lane's stops only carry free-text
     `code`/`name`/`location`/`facility` fields, so `resolveGeoCoordinate`
     (`map-geometry.service.ts`) keyword-matches those against the same curated
     catalog. A stop whose text doesn't match anything in the catalog has no
     coordinate.

2. **Estimated transit time.** For each segment that resolved a distance, divide that
   distance by a fixed speed for the transport mode used on that segment (see
   Constants below), and sum across segments. Add a fixed handling time for every stop
   in the route (this part never depends on coordinates, so it's always included in
   full even when the distance/movement-time portion is incomplete).

   The transport mode per segment comes from two different places depending on
   context, same split as above:
   - **Lane Builder**: `BuilderSegment.transportMode` — one real value per leg,
     already tracked in lockstep with checkpoint count.
   - **Lane Overview**: the arriving stop's own `LaneStop.type` field (the same
     vocabulary lane-editor's transport-mode picker edits per stop) is read as "the
     mode used to reach this stop".

3. **Number of stops.** A direct count of the stop sequence — always computable,
   never depends on coordinates.

4. **Number of transfers.** Walking the sequence of per-segment transport modes in
   order, count how many times the mode changes from one segment to the next (e.g.
   Air Hub → Ground/Reefer). Also always computable, independent of coordinates.

5. **Aggregated compliance status.** Reused as-is from the existing compliance
   rollup — `laneComplianceSummary` (lane-overview) / `complianceAssessment().summary`
   (lane-builder), both already computed server-side by `compliance/engine.go`. Not
   recomputed or duplicated by this feature.

## Missing coordinates

If a stop's coordinate can't be resolved, the segment(s) touching it are excluded from
both the distance sum and the transit-time sum — **never substituted with zero**. The
UI reflects this explicitly: instead of a number, it shows *"Estimate incomplete: N
stops without coordinates"*. Stop count and transfer count are shown regardless (they
never depended on coordinates), but distance and transit time are withheld entirely
rather than showing a partial sum that could be mistaken for the whole route's total.

## Constants (`ROUTE_ESTIMATE_CONSTANTS`, `route-estimate.util.ts`)

All speed and handling-time assumptions live in one exported object, each with a
comment on where the figure comes from. None of them are measured from real
carrier/fleet telemetry — this app has none — every value is a commonly-cited
rule-of-thumb for that mode's typical *scheduled* speed (not top/cruise speed):

| Constant | Value | Basis |
|---|---|---|
| `AIR_SPEED_KMH` | 700 | Long-haul cargo flight block speed (door-to-door average, including climb/descent/taxi) |
| `GROUND_SPEED_KMH` | 60 | Long-haul road freight average, accounting for rest breaks/traffic/border crossings |
| `RAIL_SPEED_KMH` | 80 | Freight rail average scheduled speed (mixed intermodal service) |
| `SEA_SPEED_KMH` | 33 | ~18 knots — typical container-ship *service* (not maximum) speed |
| `FINAL_MILE_SPEED_KMH` | 40 | Urban/suburban last-mile delivery van, including stops |
| `WAREHOUSE_TRANSFER_SPEED_KMH` | 20 | Short intra-site or drayage move between adjacent facilities |
| `DEFAULT_SPEED_KMH` | 60 | Fallback for a transport-mode string this app doesn't recognize |
| `HANDLING_TIME_HOURS_PER_STOP` | 3 | Fixed dwell/processing time per stop (unload, inspect, paperwork, reload) — one flat figure, not mode- or facility-specific, since there's no real dwell-time data to differentiate them |

## Honest rounding

Distance is rounded to the nearest 10 km (a great-circle estimate has no business
claiming meter precision); duration is rounded to the nearest whole hour and shown as
e.g. `~15h` — never a false-precision `14h 37m`. See `formatEstimatedDistanceKm` /
`formatEstimatedDurationHours`.
