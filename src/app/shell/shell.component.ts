import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router, RouterLink, RouterLinkActive, RouterOutlet } from '@angular/router';
import { LaneWorkspaceStore } from '../core/lane-workspace.store';
import { SessionStore } from '../core/session.store';
import { ToastService } from '../core/toast.service';
import { buildSearchResults, MIN_SEARCH_QUERY_LENGTH, SearchResult } from '../core/search.util';
import { ComplianceRiskService } from '../core/compliance-risk.service';

/**
 * Workspace layout: topbar (brand, global search, profile) + sidebar
 * navigation + routed page content. Replaces the `workspace-shell` markup
 * that used to be duplicated inline inside the single monolithic component;
 * now a real Angular layout route wrapping the five workspace pages.
 */
@Component({
  selector: 'app-shell',
  standalone: true,
  imports: [CommonModule, FormsModule, RouterLink, RouterLinkActive, RouterOutlet],
  templateUrl: './shell.component.html',
  styleUrls: ['./shell.component.css'],
  changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShellComponent {
  private readonly router = inject(Router);
  private readonly session = inject(SessionStore);
  private readonly complianceRisk = inject(ComplianceRiskService);
  protected readonly toastService = inject(ToastService);
  protected readonly workspace = inject(LaneWorkspaceStore);

  readonly laneManagementExpanded = this.workspace.laneManagementExpanded;

  // Блок 3 item 5 (round 3): number of certifications expiring in the next
  // 30 days, across the caller's own lanes — zero is not shown at all
  // (see the template), rather than a distracting "0" badge.
  readonly expiringSoonCount = signal(0);

  // ── Global search (Task 2) ──────────────────────────────────────────────
  // "Risk events" was in scope but has no real data source right now —
  // see search.util.ts's doc comment for why — so it's left out of both
  // the results and the placeholder below rather than faked.
  readonly minSearchQueryLength = MIN_SEARCH_QUERY_LENGTH;
  readonly searchOpen = signal(false);
  readonly rawQuery = signal('');
  private readonly debouncedQuery = signal('');
  readonly activeIndex = signal(-1);
  private debounceHandle: ReturnType<typeof setTimeout> | undefined;
  private blurCloseHandle: ReturnType<typeof setTimeout> | undefined;

  readonly searchGroups = computed(() => buildSearchResults(this.workspace.laneVariants(), this.debouncedQuery()));
  readonly flatResults = computed<SearchResult[]>(() => this.searchGroups().flatMap((g) => g.results));
  readonly showEmptyState = computed(
    () => this.rawQuery().trim().length >= this.minSearchQueryLength && this.debouncedQuery().trim().length >= this.minSearchQueryLength && this.searchGroups().length === 0,
  );

  constructor() {
    void this.complianceRisk
      .getExpiringOverview(30)
      .then((overview) => this.expiringSoonCount.set(overview.expiring_soon.length))
      .catch(() => {}); // best-effort — a missing badge is not worth a toast on every page load
  }

  toggleLaneManagement(): void {
    this.workspace.toggleLaneManagement();
  }

  onSearchInput(value: string): void {
    this.rawQuery.set(value);
    // Keep the pre-existing store signal in sync — lane-editor's own
    // filteredLaneStops() still reads it for its local list filter, and
    // this topbar search is additive, not a replacement for that.
    this.workspace.setSearchQuery(value);
    this.searchOpen.set(true);
    clearTimeout(this.debounceHandle);
    this.debounceHandle = setTimeout(() => {
      this.debouncedQuery.set(value);
      this.activeIndex.set(-1);
    }, 250);
  }

  onSearchFocus(): void {
    clearTimeout(this.blurCloseHandle);
    if (this.rawQuery().trim().length >= this.minSearchQueryLength) {
      this.searchOpen.set(true);
    }
  }

  // Delayed like lane-builder's autocomplete (closeAutocompleteDelayed) —
  // a plain (blur) would fire before a result's (click) is processed,
  // closing the dropdown before the click can navigate anywhere.
  onSearchBlur(): void {
    clearTimeout(this.blurCloseHandle);
    this.blurCloseHandle = setTimeout(() => this.closeSearch(), 200);
  }

  closeSearch(): void {
    this.searchOpen.set(false);
    this.activeIndex.set(-1);
  }

  onSearchKeydown(event: KeyboardEvent): void {
    const results = this.flatResults();
    switch (event.key) {
      case 'ArrowDown':
        event.preventDefault();
        if (results.length) {
          this.activeIndex.set((this.activeIndex() + 1) % results.length);
          this.searchOpen.set(true);
        }
        break;
      case 'ArrowUp':
        event.preventDefault();
        if (results.length) {
          this.activeIndex.set((this.activeIndex() - 1 + results.length) % results.length);
          this.searchOpen.set(true);
        }
        break;
      case 'Enter': {
        event.preventDefault();
        const idx = this.activeIndex();
        const target = idx >= 0 ? results[idx] : results[0];
        if (target) this.activateResult(target);
        break;
      }
      case 'Escape':
        event.preventDefault();
        this.closeSearch();
        break;
    }
  }

  activeDescendantId(): string | null {
    const idx = this.activeIndex();
    return idx >= 0 ? `search-option-${idx}` : null;
  }

  isActiveResult(result: SearchResult): boolean {
    const idx = this.activeIndex();
    return idx >= 0 && this.flatResults()[idx]?.key === result.key;
  }

  optionId(result: SearchResult): string {
    const idx = this.flatResults().findIndex((r) => r.key === result.key);
    return `search-option-${idx}`;
  }

  activateResult(result: SearchResult): void {
    clearTimeout(this.blurCloseHandle);
    this.workspace.setActiveLane(result.laneId);
    if (result.kind === 'stop' && result.stopId !== undefined) {
      this.workspace.selectStop(result.stopId);
    }
    this.rawQuery.set('');
    this.debouncedQuery.set('');
    this.workspace.setSearchQuery('');
    this.closeSearch();
    void this.router.navigate(['lane-overview']);
  }

  logout(): void {
    this.session.logout();
    this.toastService.show('Portal session closed.', 'info');
    void this.router.navigate(['auth']);
  }
}
