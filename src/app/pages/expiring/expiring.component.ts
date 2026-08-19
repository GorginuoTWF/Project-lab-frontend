import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import {
  ComplianceRiskService,
  ExpiringCertification,
  ExpiringOverview,
  UnknownOrNotHeldCertification,
} from '../../core/compliance-risk.service';

type ExpiryWindow = 'expired' | '0-30' | '31-60' | '61-90';

interface ExpiringRow extends ExpiringCertification {
  daysRemaining: number;
  window: ExpiryWindow;
}

const WINDOW_LABEL: Record<ExpiryWindow, string> = {
  expired: 'Expired',
  '0-30': '0-30 days',
  '31-60': '31-60 days',
  '61-90': '61-90 days',
};
const WINDOW_ORDER: ExpiryWindow[] = ['expired', '0-30', '31-60', '61-90'];

/**
 * "What's Expiring" (Блок 3, round 3) — the literal expansion of the
 * task's own "action expired/action expiring" framing into a dedicated
 * screen, not just a sidebar count. Fetches the full 90-day window once
 * (GET /api/expiring?days=90) and buckets client-side into
 * expired/0-30/31-60/61-90 by real days-remaining arithmetic, rather than
 * making four separate backend calls for four fixed windows.
 */
@Component({
  selector: 'app-expiring-page',
  standalone: true,
  imports: [CommonModule, RouterLink],
  templateUrl: './expiring.component.html',
  styleUrls: ['./expiring.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ExpiringPageComponent {
  private readonly complianceRisk = inject(ComplianceRiskService);

  readonly loading = signal(false);
  readonly error = signal('');
  private readonly overview = signal<ExpiringOverview | null>(null);

  readonly windowOrder = WINDOW_ORDER;
  readonly windowLabel = WINDOW_LABEL;

  readonly rows = computed<ExpiringRow[]>(() => {
    const data = this.overview();
    if (!data) return [];
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const toRow = (cert: ExpiringCertification): ExpiringRow => {
      const expiry = new Date(cert.expires_at + 'T00:00:00');
      const daysRemaining = Math.round((expiry.getTime() - today.getTime()) / (24 * 60 * 60 * 1000));
      const window: ExpiryWindow = daysRemaining < 0 ? 'expired' : daysRemaining <= 30 ? '0-30' : daysRemaining <= 60 ? '31-60' : '61-90';
      return { ...cert, daysRemaining, window };
    };
    return [...data.expired, ...data.expiring_soon].map(toRow).sort((a, b) => a.daysRemaining - b.daysRemaining);
  });

  readonly rowsByWindow = computed<Record<ExpiryWindow, ExpiringRow[]>>(() => {
    const grouped: Record<ExpiryWindow, ExpiringRow[]> = { expired: [], '0-30': [], '31-60': [], '61-90': [] };
    for (const row of this.rows()) grouped[row.window].push(row);
    return grouped;
  });

  readonly unknownOrNotHeld = computed<UnknownOrNotHeldCertification[]>(() => this.overview()?.unknown_or_not_held ?? []);

  constructor() {
    void this.load();
  }

  async load(): Promise<void> {
    this.loading.set(true);
    this.error.set('');
    try {
      const overview = await this.complianceRisk.getExpiringOverview(90);
      this.overview.set(overview);
    } catch {
      this.error.set('Could not load expiring certifications — is the backend running?');
    } finally {
      this.loading.set(false);
    }
  }
}
