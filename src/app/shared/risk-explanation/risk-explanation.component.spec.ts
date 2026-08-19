import { TestBed } from '@angular/core/testing';
import { RiskExplanationComponent } from './risk-explanation.component';
import { RiskVerdict } from '../../core/models';

function makeVerdict(overrides: Partial<RiskVerdict> = {}): RiskVerdict {
  return {
    level: 'low',
    score: 90,
    coverage: 1,
    factors: [],
    notEvaluated: [],
    ...overrides,
  };
}

describe('RiskExplanationComponent', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [RiskExplanationComponent],
    }).compileComponents();
  });

  // Блок 4 (round 2): "no risk type in the project renders without an
  // explanation source" — the component's verdict input is
  // input.required<RiskVerdict>(), so rendering it with no verdict bound at
  // all must fail loudly (Angular's NG0950) rather than silently show an
  // empty/undefined panel.
  it('throws when rendered without a verdict bound', () => {
    const fixture = TestBed.createComponent(RiskExplanationComponent);
    expect(() => fixture.detectChanges()).toThrow();
  });

  it('throws when rendered without a domainLabel bound', () => {
    const fixture = TestBed.createComponent(RiskExplanationComponent);
    fixture.componentRef.setInput('verdict', makeVerdict());
    expect(() => fixture.detectChanges()).toThrow();
  });

  it('renders the level label once both required inputs are bound', () => {
    const fixture = TestBed.createComponent(RiskExplanationComponent);
    fixture.componentRef.setInput('verdict', makeVerdict({ level: 'blocked' }));
    fixture.componentRef.setInput('domainLabel', 'Operational risk');
    expect(() => fixture.detectChanges()).not.toThrow();
    const text = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(text).toContain('Blocked');
    expect(text).toContain('Operational risk');
  });
});
