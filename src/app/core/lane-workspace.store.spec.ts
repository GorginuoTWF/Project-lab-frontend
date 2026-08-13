import { TestBed } from '@angular/core/testing';
import { LaneWorkspaceStore } from './lane-workspace.store';
import { LaneStopDraft, ReportDraft } from './models';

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
      leadTime: '6 Hours', laneLabel: 'Buffer', facility: 'AMS Buffer', reliability: '',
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
      riskTag: '', leadTime: '', laneLabel: '', facility: '', reliability: '', summary: '', planNotes: '',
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
});
