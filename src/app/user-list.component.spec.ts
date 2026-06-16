import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { LaneBuilderComponent } from './user-list.component';

describe('LaneBuilderComponent', () => {
  beforeEach(async () => {
    localStorage.clear();
    localStorage.setItem('aviso-portal-session', JSON.stringify({ email: 'ops@4viso.com' }));

    await TestBed.configureTestingModule({
      imports: [LaneBuilderComponent],
      providers: [
        provideRouter([
          {
            path: 'auth',
            component: LaneBuilderComponent,
            data: { section: 'auth' },
          },
          {
            path: 'lane-builder',
            component: LaneBuilderComponent,
            data: { section: 'lane-builder' },
          },
          {
            path: 'lane-overview',
            component: LaneBuilderComponent,
            data: { section: 'lane-overview' },
          },
          { path: '**', redirectTo: 'lane-builder' },
        ]),
      ],
    }).compileComponents();
  });

  it('adds, replaces, and deletes a lane stop', () => {
    const fixture = TestBed.createComponent(LaneBuilderComponent);
    const component = fixture.componentInstance;
    const initialCount = component.laneStops().length;

    component.stopDraft = {
      code: 'AMS-XD',
      name: 'Amsterdam Cross Dock',
      location: 'Amsterdam, Netherlands',
      type: 'Cross Dock',
      temperature: '2C - 8C',
      complianceStatus: 'GDP Ready',
      riskTag: 'Monitor',
      leadTime: '6 Hours',
      laneLabel: 'Buffer',
      facility: 'AMS Buffer',
      summary: 'Contingency buffer added for the lane.',
      planNotes: 'Pickup: Prepare pallets\nDispatch: Rebook final handoff',
    };

    component.saveStop();
    expect(component.laneStops().length).toBe(initialCount + 1);

    const addedStop = component.laneStops().find((stop) => stop.code === 'AMS-XD');
    expect(addedStop).toBeTruthy();

    component.editStop(addedStop!);
    component.stopDraft = { ...component.stopDraft, name: 'Amsterdam Control Tower' };
    component.saveStop();

    expect(component.laneStops().find((stop) => stop.id === addedStop!.id)?.name).toBe(
      'Amsterdam Control Tower',
    );

    component.deleteStop(addedStop!.id);
    expect(component.laneStops().length).toBe(initialCount);
  });

  it('adds, replaces, deletes, and sorts reports', () => {
    const fixture = TestBed.createComponent(LaneBuilderComponent);
    const component = fixture.componentInstance;
    const initialCount = component.reportRows().length;

    component.reportDraft = {
      name: 'Lane Capacity Flash',
      owner: 'Ops Control',
      status: 'Draft',
      variance: '-0.5%',
      updatedOn: '2026-04-29',
    };

    component.saveReport();
    expect(component.reportRows().length).toBe(initialCount + 1);

    const addedReport = component.reportRows().find((row) => row.name === 'Lane Capacity Flash');
    expect(addedReport).toBeTruthy();

    component.editReport(addedReport!);
    component.reportDraft = { ...component.reportDraft, owner: 'Network Command' };
    component.saveReport();

    expect(component.reportRows().find((row) => row.id === addedReport!.id)?.owner).toBe(
      'Network Command',
    );

    component.applyReportViewMode('owner');
    expect(component.filteredReportRows()[0].owner <= component.filteredReportRows()[1].owner).toBe(
      true,
    );

    component.deleteReport(addedReport!.id);
    expect(component.reportRows().length).toBe(initialCount);
  });
});
