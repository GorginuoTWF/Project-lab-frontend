import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, input, output } from '@angular/core';
import { NotEvaluatedItem, NotEvaluatedReason, RiskFactor, RiskVerdict, RiskVerdictLevel } from '../../core/models';

const LEVEL_LABEL: Record<RiskVerdictLevel, string> = {
  blocked: 'Blocked',
  high: 'High',
  medium: 'Medium',
  low: 'Low',
  insufficient_data: 'Insufficient data',
};

const NOT_EVALUATED_REASON_LABEL: Record<NotEvaluatedReason, string> = {
  company_not_linked: 'No company was linked to this stop when it was last evaluated.',
  carrier_not_assigned: 'No carrier was assigned to this leg when it was last evaluated.',
  lead_time_missing: 'Lead time was not set, so this leg could not be evaluated.',
  no_data: 'This has not been evaluated yet.',
};

/**
 * Блок 3: the shared verdict-explanation popover. Renders whatever a
 * RiskVerdict says — it never recomputes a level or decides severity
 * itself (see risk-explanation.service.ts's doc comment for why that
 * matters). Used the same way on every screen with a risk badge: the
 * badge/chip stays owned by the caller, this component is the panel that
 * opens when it's clicked.
 *
 * Section order is fixed (rule 3.3): blockers first (what makes this
 * high/blocked), then unknown (not confirmed, why it still counts as
 * risk), then not-evaluated (what was skipped and why, with a way to go
 * fix it), then positives (what's actually lowering risk) — a reader
 * should never have to hunt for the reason a verdict is bad before seeing
 * anything else.
 */
@Component({
  selector: 'app-risk-explanation',
  standalone: true,
  imports: [CommonModule],
  templateUrl: './risk-explanation.component.html',
  styleUrls: ['./risk-explanation.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class RiskExplanationComponent {
  readonly verdict = input.required<RiskVerdict>();
  // Rule 3.2.5: two engines never share one unlabeled badge — the caller
  // always says which domain this explanation is for.
  readonly domainLabel = input.required<string>();

  readonly close = output<void>();
  readonly notEvaluatedAction = output<NotEvaluatedItem>();

  readonly levelLabel = computed(() => LEVEL_LABEL[this.verdict().level]);
  readonly coveragePct = computed(() => Math.round(this.verdict().coverage * 100));

  readonly blockers = computed(() => this.verdict().factors.filter((f) => f.severity === 'blocker'));
  readonly unknowns = computed(() => this.verdict().factors.filter((f) => f.severity === 'unknown'));
  readonly positives = computed(() => this.verdict().factors.filter((f) => f.severity === 'positive'));
  readonly otherFactors = computed(() => this.verdict().factors.filter((f) => f.severity === 'major' || f.severity === 'minor'));
  readonly notEvaluated = computed(() => this.verdict().notEvaluated);

  notEvaluatedReasonText(item: NotEvaluatedItem): string {
    return NOT_EVALUATED_REASON_LABEL[item.reason];
  }

  factorSourceLabel(factor: RiskFactor): string {
    return factor.scope === 'lane' ? 'Lane' : factor.scope === 'leg' ? `Leg ${factor.refId ?? ''}` : `Stop ${factor.refId ?? ''}`;
  }

  onBackdropClick(): void {
    this.close.emit();
  }

  onNotEvaluatedAction(item: NotEvaluatedItem, event: Event): void {
    event.stopPropagation();
    this.notEvaluatedAction.emit(item);
  }
}
