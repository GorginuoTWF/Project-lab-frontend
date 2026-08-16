// Global topbar search (feature/ui-fixes-and-route-estimate, Task 2).
// Pure functions only — no Angular, no signals — so the matcher and the
// grouping logic can be unit-tested directly, without TestBed.
//
// Only two categories are implemented: Lanes and Stops, both sourced
// from lane-workspace.store.ts's already-loaded LaneVariant[] (no new
// network request per keystroke). A third category — "risk events" from
// compliance-risk.service.ts — was in scope but is deliberately absent:
// the backend has no endpoint that lists compliance findings across a
// user's lanes, only GET /api/lanes/{id}/risk-assessment computed fresh
// per lane on demand. Building a searchable index of that would mean
// either fetching every lane's full assessment on every keystroke (slow,
// wasteful, and inconsistent with the 250ms debounce this is supposed to
// respect) or fetching once and silently going stale. Neither is honest
// "search", so the category is left out rather than faked — see
// shell.component.ts's searchUnavailableNote.

import { LaneVariant } from './models';

export const MIN_SEARCH_QUERY_LENGTH = 2;

export type SearchResultKind = 'lane' | 'stop';

export interface SearchResult {
  kind: SearchResultKind;
  key: string;
  title: string;
  subtitle: string;
  laneId: LaneVariant['id'];
  stopId?: number;
}

export interface SearchResultGroup {
  kind: SearchResultKind;
  label: string;
  results: SearchResult[];
}

/**
 * Case-insensitive, diacritic-insensitive normalization — "é" and "e"
 * (or "Kraków" and "krakow") should match the same way "É" and "e" do.
 * NFD decomposes accented characters into a base letter plus a combining
 * mark (U+0300-U+036F), which is then stripped.
 */
export function normalizeForSearch(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase();
}

export function matchesSearchQuery(text: string, normalizedQuery: string): boolean {
  if (!normalizedQuery) return false;
  return normalizeForSearch(text).includes(normalizedQuery);
}

/**
 * Groups and ranks search results across every lane and every stop on
 * every lane. Returns [] for a query shorter than MIN_SEARCH_QUERY_LENGTH
 * (after trimming) — the caller is expected to treat that the same as
 * "search not active yet", not as "no results".
 */
export function buildSearchResults(laneVariants: readonly LaneVariant[], rawQuery: string): SearchResultGroup[] {
  const trimmed = rawQuery.trim();
  if (trimmed.length < MIN_SEARCH_QUERY_LENGTH) return [];
  const query = normalizeForSearch(trimmed);

  const laneResults: SearchResult[] = [];
  const stopResults: SearchResult[] = [];

  for (const lane of laneVariants) {
    if (matchesSearchQuery(lane.label, query) || matchesSearchQuery(lane.title, query)) {
      laneResults.push({
        kind: 'lane',
        key: `lane:${lane.id}`,
        title: lane.label,
        subtitle: lane.title,
        laneId: lane.id,
      });
    }

    for (const stop of lane.stops) {
      const haystack = [stop.code, stop.name, stop.location, stop.facility];
      if (haystack.some((field) => matchesSearchQuery(field, query))) {
        stopResults.push({
          kind: 'stop',
          key: `stop:${lane.id}:${stop.id}`,
          title: stop.name,
          subtitle: `${lane.label} · ${stop.location}`,
          laneId: lane.id,
          stopId: stop.id,
        });
      }
    }
  }

  const groups: SearchResultGroup[] = [];
  if (laneResults.length) groups.push({ kind: 'lane', label: 'Lanes', results: laneResults });
  if (stopResults.length) groups.push({ kind: 'stop', label: 'Stops', results: stopResults });
  return groups;
}
