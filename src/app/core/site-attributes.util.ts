// Task 6 (feature/ui-fixes-and-route-estimate): storage type (a site
// attribute) and transport-mode capability (also a site attribute, from
// which a SEGMENT's available modes are derived as the intersection of
// both endpoints) — pure, Angular-free, deterministic. No Math.random
// anywhere: every "demo" value is derived from a stable hash of the site's
// own id, so the same stop always yields the same result on every render.
//
// IMPORTANT — what this module does NOT claim to do: the backend
// `products` table still has no column for this (see migrations/
// 0004_products.sql — product has only name). `companies` did not either
// until migrations/0024_company_city_and_storage_type.sql (round 3) added a
// real `storage_type` column — but this module's STORAGE_TYPES vocabulary
// was never reconciled with that column's CHECK constraint (round 4 audit:
// this file said 'frozen', the backend says 'frozen_minus_20' — same
// concept, renamed here to match). Even reconciled, this module still
// computes its value from a deterministic hash of the site id, not by
// reading the real company row — so it remains a demo-quality STAND-IN for
// a real site/product attribute lookup, not a real fact fetched from
// anywhere. The
// two required risk linkages below (deriveSiteCapabilityRiskFlags) are
// wired into RiskEngineService's real, already-existing CLIENT-SIDE
// operational-risk score — a genuine, testable effect, not a decorative
// badge — but this is explicitly NOT the server-computed compliance-risk
// system (compliance/engine.go). Making these attributes affect COMPLIANCE
// risk for real would need backend schema + engine changes; see the
// scope estimate in this session's final report rather than faking that
// integration here.

import { LaneStop, SiteCapabilityRiskFlag } from './models';

export const STORAGE_TYPES = [
  'ambient',
  'cold_chain_2_8',
  'frozen_minus_20',
  'bonded_warehouse',
  'controlled_substance_vault',
  'cross_dock',
  // Reachable ~1-in-7 of the time by design (see hashToIndex below) — this
  // is the "mandatory fallback for a site with no data" the task requires,
  // kept as a real, testable outcome rather than dead code that's never hit.
  'unspecified',
] as const;
export type StorageType = (typeof STORAGE_TYPES)[number];

export const STORAGE_TYPE_LABEL: Record<StorageType, string> = {
  ambient: 'Ambient',
  cold_chain_2_8: 'Cold Chain (2-8°C)',
  frozen_minus_20: 'Frozen',
  bonded_warehouse: 'Bonded Warehouse',
  controlled_substance_vault: 'Controlled Substance Vault',
  cross_dock: 'Cross-Dock',
  unspecified: 'Unspecified',
};

// Same vocabulary lane-editor's transport-mode picker already uses
// (transportModeOptions in lane-editor.component.ts) — reused here rather
// than inventing a second one.
export const TRANSPORT_MODE_VOCABULARY = [
  'Air Hub',
  'Transit Hub',
  'Ground/Reefer',
  'Direct Charter',
  'Final Mile Van',
  'Rail Transport',
  'Sea Freight',
  'Warehouse Transfer',
] as const;

// FNV-1a-style string hash — small, dependency-free, stable across runs
// and platforms (unlike relying on object identity or insertion order).
function hashToIndex(key: string, buckets: number): number {
  let hash = 2166136261;
  for (let i = 0; i < key.length; i++) {
    hash ^= key.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return Math.abs(hash) % buckets;
}

/** Deterministic storage-type attribute of a site (company/stop). null siteId (no company assigned) -> 'unspecified'. */
export function storageTypeForSite(siteId: number | string | null): StorageType {
  if (siteId === null || siteId === undefined) return 'unspecified';
  return STORAGE_TYPES[hashToIndex(`storage:${siteId}`, STORAGE_TYPES.length)];
}

/**
 * Deterministic subset of TRANSPORT_MODE_VOCABULARY a site supports.
 * Returns null (not []) when siteId is unknown — "we don't know" must
 * never collapse a segment's available modes to zero by looking like "this
 * site supports nothing" (see availableTransportModesForSegment).
 */
export function supportedTransportModesForSite(siteId: number | string | null): readonly string[] | null {
  if (siteId === null || siteId === undefined) return null;
  const supported = TRANSPORT_MODE_VOCABULARY.filter((mode) => hashToIndex(`mode:${siteId}:${mode}`, 3) !== 0);
  // Every real site supports at least one mode — an empty result here would
  // be an artifact of the hash, not a meaningful "supports nothing".
  return supported.length > 0 ? supported : [TRANSPORT_MODE_VOCABULARY[hashToIndex(`mode-fallback:${siteId}`, TRANSPORT_MODE_VOCABULARY.length)]];
}

/**
 * A segment's available transport modes = the intersection of what both
 * endpoint sites support. An endpoint with an unknown site (null) doesn't
 * narrow the intersection at all — "we don't know" must never fabricate a
 * restriction that isn't there.
 */
export function availableTransportModesForSegment(
  fromSiteId: number | string | null,
  toSiteId: number | string | null,
): readonly string[] {
  const fromModes = supportedTransportModesForSite(fromSiteId);
  const toModes = supportedTransportModesForSite(toSiteId);
  if (fromModes === null && toModes === null) return TRANSPORT_MODE_VOCABULARY;
  if (fromModes === null) return toModes!;
  if (toModes === null) return fromModes;
  return fromModes.filter((mode) => toModes!.includes(mode));
}

// ── Risk linkages (the actually-required part of Task 6) ─────────────────

/**
 * A temperature string indicates cold-chain handling is required. Reads
 * the same free-text `LaneStop.temperature` field lane-editor's
 * temperature picker writes (`'2C - 8C (Cold Chain)'`, `'-20C Frozen'`,
 * demo strings like `'Cold Room'`) — an existing real field, not a new
 * invented one. `'15C - 25C (Ambient)'` and similar correctly don't match.
 */
export function requiresColdChainHandling(temperature: string | null | undefined): boolean {
  return /cold|frozen|2\s*c\s*-\s*8\s*c|-\s*20\s*c/i.test(temperature ?? '');
}

// Блок 5: the lane-builder's CERTIFICATION field used to show a static
// "GDP + IATA CEIV" placeholder on every checkpoint, unconditionally — no
// code anywhere actually derived it from that checkpoint's own
// temperature/mode, so it read as either a fixed example or (worse) a
// real suggestion, with no way to tell which. This is a genuinely NEW,
// intentionally narrow rule, not a relabeling of prior behavior: only the
// one combination this app's own demo data already establishes a
// convention for (a cold-chain-requiring stop, by transport mode) gets a
// suggestion; everything else returns null rather than guessing. See
// docs/RISK_MODEL.md for the full rule and why it stops here.
export function deriveCertificationRequirement(temperature: string | null | undefined, mode: string | null | undefined): string | null {
  if (!requiresColdChainHandling(temperature)) return null;
  const normalizedMode = (mode ?? '').toLowerCase();
  if (normalizedMode.includes('air') || normalizedMode.includes('charter')) return 'GDP + IATA CEIV Pharma';
  if (normalizedMode.includes('ground') || normalizedMode.includes('reefer') || normalizedMode.includes('sea') || normalizedMode.includes('ship')) return 'GDP';
  return null;
}

/**
 * Heuristic: does this lane's own text identify it as carrying a
 * controlled substance? There is no structured product attribute for this
 * anywhere in the app (frontend or backend) — the backend catalog's
 * "Controlled Substance (Opioid Analgesic)" product (migrations/
 * 0018_product_catalog.sql) is only ever referenced by name, in free text.
 * This checks a lane's title/label/summary for that same phrase — real
 * text the lane actually carries, not a fabricated flag, but explicitly a
 * heuristic proxy, not a certainty. A real implementation would read this
 * from a structured backend product attribute (see the scope estimate in
 * the final report).
 */
export function isControlledSubstanceText(text: string | null | undefined): boolean {
  return /controlled substance/i.test(text ?? '');
}

// Блок 2 (round 2): REQUIRED HANDLING (what the cargo needs) vs SITE
// CAPABILITY (what the site actually has) — the two ideas the old TEMP/
// STORAGE labels didn't distinguish. HandlingRequirement mirrors
// lane-editor.component.ts's own temperatureOptions vocabulary
// ('2C - 8C (Cold Chain)' / '15C - 25C (Ambient)' / '-20C Frozen') rather
// than inventing a second one.
export type HandlingRequirement = 'ambient' | 'cold_chain_2_8' | 'frozen_minus_20';

export function deriveHandlingRequirement(temperature: string | null | undefined): HandlingRequirement | null {
  const normalized = (temperature ?? '').toLowerCase();
  if (/-\s*20\s*c|frozen/.test(normalized)) return 'frozen_minus_20';
  if (/cold|2\s*c\s*-\s*8\s*c/.test(normalized)) return 'cold_chain_2_8';
  if (/ambient|15\s*c\s*-\s*25\s*c/.test(normalized)) return 'ambient';
  return null; // free text this app doesn't recognize — never guess
}

// Domain reasoning for each row: a site that's colder than required can
// always host a less-demanding requirement (a freezer can hold an ambient
// or 2-8C shipment just fine); a site that's warmer than required cannot
// (ambient storage cannot retroactively become a fridge). bonded_warehouse
// and cross_dock are customs/transfer classifications, not temperature
// infrastructure, so they carry no more capability than plain ambient
// storage. controlled_substance_vault is a SECURITY classification,
// independent of temperature — same reasoning, ambient-only unless this
// app ever adds a real "climate-controlled vault" distinction. unspecified
// means "we don't actually know" and deliberately claims no capability at
// all — see checkTemperatureCapabilityConflict's handling of it below,
// which treats an unknown capability as unverified, not as a confirmed
// conflict.
export const CAPABILITY_MATRIX: Record<StorageType, readonly HandlingRequirement[]> = {
  ambient: ['ambient'],
  bonded_warehouse: ['ambient'],
  cross_dock: ['ambient'],
  controlled_substance_vault: ['ambient'],
  cold_chain_2_8: ['ambient', 'cold_chain_2_8'],
  frozen_minus_20: ['ambient', 'cold_chain_2_8', 'frozen_minus_20'],
  unspecified: [],
};

export function siteCapabilityCoversRequirement(capability: StorageType, requirement: HandlingRequirement): boolean {
  return CAPABILITY_MATRIX[capability].includes(requirement);
}

export interface CapabilityConflict {
  conflict: boolean;
  // True when the site's own capability is 'unspecified' — too little
  // information to call this either compatible or a conflict. Distinct
  // from `conflict` so callers can route it to notEvaluated/unverified
  // handling instead of a hard block (Block 2 point 5's unverified_site).
  unverified: boolean;
  reason: string | null;
}

/**
 * The pre-selection check Block 2 asks for: names BOTH sides of a
 * conflict and the specific site, not a generic warning — e.g. "Meridian
 * office (Brussels) — bonded_warehouse, mode 2-8C unavailable".
 */
export function checkTemperatureCapabilityConflict(
  siteLabel: string,
  capability: StorageType,
  temperature: string | null | undefined,
): CapabilityConflict {
  const requirement = deriveHandlingRequirement(temperature);
  if (requirement === null) return { conflict: false, unverified: false, reason: null };
  if (capability === 'unspecified') {
    return {
      conflict: false,
      unverified: true,
      reason: `${siteLabel} — site capability is unverified, so compatibility with ${requirement} handling can't be confirmed.`,
    };
  }
  if (siteCapabilityCoversRequirement(capability, requirement)) {
    return { conflict: false, unverified: false, reason: null };
  }
  return {
    conflict: true,
    unverified: false,
    reason: `${siteLabel} — ${capability}, ${requirement} handling unavailable.`,
  };
}

/**
 * The two required linkages: a cold-chain-requiring stop whose site
 * storage can't cover it (per CAPABILITY_MATRIX — e.g. plain ambient
 * storage cannot, but a colder frozen site legitimately can), and
 * (independently) a controlled-substance lane whose stop site isn't a
 * controlled_substance_vault. Both checks run per stop, using that stop's
 * OWN requiresColdChain signal (its own temperature) for the cold-chain
 * case, but the LANE-level requiresControlledSubstanceHandling for the
 * controlled-substance case (there is no per-stop "carries a controlled
 * substance" signal — the product is a property of the whole shipment,
 * not one stop).
 */
export function deriveSiteCapabilityRiskFlags(
  stops: readonly LaneStop[],
  options: { requiresControlledSubstanceHandling: boolean },
): SiteCapabilityRiskFlag[] {
  const flags: SiteCapabilityRiskFlag[] = [];
  for (const stop of stops) {
    const storageType = storageTypeForSite(stop.id);
    // Uses the actual derived requirement level (cold_chain_2_8 vs
    // frozen_minus_20), not just a blanket "needs cold chain" boolean —
    // a cold_chain_2_8 site does NOT cover a frozen_minus_20 requirement,
    // which requiresColdChainHandling alone can't distinguish.
    const requirement = deriveHandlingRequirement(stop.temperature);
    if (requirement !== null && requirement !== 'ambient' && !siteCapabilityCoversRequirement(storageType, requirement)) {
      flags.push({
        stopId: stop.id,
        stopName: stop.name,
        kind: 'cold_chain',
        storageType,
        reason: `${stop.name}'s site storage is "${storageType}", which cannot cover ${requirement} handling (${stop.temperature}).`,
      });
    }
    if (options.requiresControlledSubstanceHandling && storageType !== 'controlled_substance_vault') {
      flags.push({
        stopId: stop.id,
        stopName: stop.name,
        kind: 'controlled_substance',
        storageType,
        reason: `${stop.name}'s site storage is "${storageType}", not controlled_substance_vault, but this lane carries a controlled substance.`,
      });
    }
  }
  return flags;
}
