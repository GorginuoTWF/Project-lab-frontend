import { TestBed } from '@angular/core/testing';
import { LaneWorkspaceStore } from './lane-workspace.store';
import { LaneStopDraft, ReportDraft } from './models';
import { estimateLabelWidth, layoutMapLabels } from './map-label-layout.util';
import { clusterMapPoints } from './map-marker-cluster.util';

describe('LaneWorkspaceStore', () => {
  let store: LaneWorkspaceStore;

  beforeEach(() => {
    // Guarded the same way the store itself accesses storage — this test
    // environment doesn't always wire up the bare `localStorage` global.
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.clear();
    }
    TestBed.configureTestingModule({});
    store = TestBed.inject(LaneWorkspaceStore);
  });

  it('adds, replaces, and deletes a lane stop on the active (main) lane', () => {
    const initialCount = store.activeLaneStops().length;

    const draft: LaneStopDraft = {
      code: 'AMS-XD', name: 'Amsterdam Cross Dock', location: 'Amsterdam, Netherlands',
      type: 'Cross Dock', temperature: '2C - 8C', complianceStatus: 'GDP Ready', riskTag: 'Monitor',
      leadTime: '6 Hours', laneLabel: 'Buffer', facility: 'AMS Buffer',
      summary: 'Contingency buffer added for the lane.',
      planNotes: 'Pickup: Prepare pallets\nDispatch: Rebook final handoff',
    };

    expect(store.saveStop(draft, null)).toBe(true);
    expect(store.activeLaneStops().length).toBe(initialCount + 1);

    const added = store.activeLaneStops().find((stop) => stop.code === 'AMS-XD');
    expect(added).toBeTruthy();

    expect(store.saveStop({ ...draft, name: 'Amsterdam Control Tower' }, added!.id)).toBe(true);
    expect(store.activeLaneStops().find((stop) => stop.id === added!.id)?.name).toBe('Amsterdam Control Tower');

    store.deleteStop(added!.id);
    expect(store.activeLaneStops().length).toBe(initialCount);
  });

  it('rejects a stop draft missing required fields', () => {
    const initialCount = store.activeLaneStops().length;
    const incomplete: LaneStopDraft = {
      code: '', name: '', location: '', type: '', temperature: '', complianceStatus: '',
      riskTag: '', leadTime: '', laneLabel: '', facility: '', summary: '', planNotes: '',
    };
    expect(store.saveStop(incomplete, null)).toBe(false);
    expect(store.activeLaneStops().length).toBe(initialCount);
  });

  it('adds, replaces, and deletes a risk report', () => {
    const initialCount = store.reportRows().length;

    const draft: ReportDraft = { name: 'Lane Capacity Flash', owner: 'Ops Control', status: 'Draft', variance: '-0.5%', updatedOn: '2026-04-29' };

    expect(store.saveReport(draft, null)).toBe(true);
    expect(store.reportRows().length).toBe(initialCount + 1);

    const added = store.reportRows().find((row) => row.name === 'Lane Capacity Flash');
    expect(added).toBeTruthy();

    expect(store.saveReport({ ...draft, owner: 'Network Command' }, added!.id)).toBe(true);
    expect(store.reportRows().find((row) => row.id === added!.id)?.owner).toBe('Network Command');

    store.deleteReport(added!.id);
    expect(store.reportRows().length).toBe(initialCount);
  });

  it('switches the active lane and resets the selected stop', () => {
    const otherLaneId = store.laneVariants()[1]?.id;
    expect(otherLaneId).toBeTruthy();

    store.selectStop(store.activeLaneStops()[0]?.id ?? 1);
    store.setActiveLane(otherLaneId!);

    expect(store.activeLaneId()).toBe(otherLaneId);
    expect(store.activeStopId()).toBeNull();
  });

  // Блок 1 regression: the Selected Checkpoint panel used to read a
  // page-independent lane-builder draft (routeConfig) instead of the
  // actually-displayed lane's own stops — so a stale builder draft (e.g.
  // "Oslo, Norway" -> "London, United Kingdom") leaked into every lane's
  // panel regardless of which real lane was on screen.
  it("activeLaneEndpoints reflects the ACTIVE lane's own first/last stop, not the lane-builder's draft routeConfig", () => {
    store.routeConfig.set({
      originLocation: 'Oslo, Norway',
      originSite: '',
      destinationLocation: 'London, United Kingdom',
      destinationSite: '',
      temperature: '2C - 8C (Cold Chain)',
      serviceLevel: '',
    });

    const bostonLane = store.laneVariants().find((lane) => lane.id === 'lane-7');
    expect(bostonLane).toBeTruthy();
    store.setActiveLane(bostonLane!.id);

    const stops = store.activeLaneStops();
    const endpoints = store.activeLaneEndpoints();
    expect(endpoints.start).toBe(stops[0].location);
    expect(endpoints.destination).toBe(stops[stops.length - 1].location);
    expect(endpoints.start).not.toContain('Oslo');
    expect(endpoints.destination).not.toContain('London');
  });

  it('activeLaneEndpoints changes when switching to a lane from a different group', () => {
    // 'main' and 'lane-2'..'lane-6' deliberately share the same shipment
    // (same origin/destination, alternate routing) — 'lane-7' (Boston
    // group) is a genuinely different shipment and must show different
    // endpoints.
    store.setActiveLane('main');
    const endpointsMain = store.activeLaneEndpoints();
    store.setActiveLane('lane-7');
    const endpointsLane7 = store.activeLaneEndpoints();

    expect(endpointsLane7).not.toEqual(endpointsMain);
  });

  it('routeMapSegments has exactly stops.length - 1 entries and stays in sync when the active lane changes', () => {
    store.laneVariants().slice(0, 4).forEach((lane) => {
      store.setActiveLane(lane.id);
      expect(store.routeMapSegments().length).toBe(store.activeLaneStops().length - 1);
    });
  });

  it('selecting a different stop changes selectedStop without changing activeLaneEndpoints', () => {
    const stops = store.activeLaneStops();
    expect(stops.length).toBeGreaterThan(1);

    store.selectStop(stops[0].id);
    const endpointsBefore = store.activeLaneEndpoints();
    const firstSelected = store.selectedStop();

    store.selectStop(stops[1].id);
    const endpointsAfter = store.activeLaneEndpoints();
    const secondSelected = store.selectedStop();

    expect(secondSelected?.id).not.toBe(firstSelected?.id);
    expect(endpointsAfter).toEqual(endpointsBefore);
  });

  // Блок 2 acceptance criterion: on the demo lane (lane-7, BRU -> JFK ->
  // BOS — the exact route from the reported bug, whose JFK/Boston markers
  // sit close together at default/full-world zoom), no two VISIBLE labels'
  // boxes overlap. Reproduces exactly what SupplyChainMapComponent does
  // (cluster, then lay out labels for the resulting singles) against real
  // projected coordinates, at the app's actual default zoom (zoomScale 1).
  it('produces no overlapping visible labels for the BRU -> JFK -> BOS demo lane at default zoom', () => {
    store.setActiveLane('lane-7');
    const points = store.routeMapPoints();
    expect(points.length).toBeGreaterThan(1);

    const zoomScale = 1; // default/full-world zoom, matching the reported bug's screenshot
    const clusters = clusterMapPoints(points, 6 * zoomScale);
    const singles = clusters.filter((c) => c.members.length === 1).map((c) => c.members[0]);
    const fontSize = 3;
    const gap = 1.6 * zoomScale;
    const inputs = singles.map((p) => ({ x: p.x, y: p.y, text: p.label, priority: p.isActive ? 3 : 1 }));
    const placements = layoutMapLabels(inputs, fontSize, gap);

    function boxOf(i: number) {
      const p = singles[i];
      const placement = placements[i];
      const width = estimateLabelWidth(p.label, fontSize);
      const height = fontSize * 1.3;
      let x0: number, x1: number;
      if (placement.anchor === 'start') { x0 = p.x + placement.dx; x1 = x0 + width; }
      else if (placement.anchor === 'end') { x0 = p.x + placement.dx - width; x1 = p.x + placement.dx; }
      else { x0 = p.x + placement.dx - width / 2; x1 = p.x + placement.dx + width / 2; }
      const y0 = p.y + placement.dy - height / 2;
      return { x0, y0, x1, y1: y0 + height };
    }

    const visible = placements.map((p, i) => (p.visible ? i : -1)).filter((i) => i >= 0);
    for (let a = 0; a < visible.length; a++) {
      for (let b = a + 1; b < visible.length; b++) {
        const boxA = boxOf(visible[a]);
        const boxB = boxOf(visible[b]);
        const overlap = boxA.x0 < boxB.x1 && boxA.x1 > boxB.x0 && boxA.y0 < boxB.y1 && boxA.y1 > boxB.y0;
        expect(overlap).toBe(false);
      }
    }
  });
});
