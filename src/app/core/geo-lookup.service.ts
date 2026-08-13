import { Injectable } from '@angular/core';
import { LOGISTICS_LOCATIONS } from './demo-data';
import { LogisticsLocation } from './models';

/** City/airport search used by the Lane Builder's origin/destination/checkpoint autocomplete. */
@Injectable({ providedIn: 'root' })
export class GeoLookupService {
  suggest(query: string, limit = 8): LogisticsLocation[] {
    const q = query.trim().toLowerCase();
    if (q.length < 2) return [];
    return LOGISTICS_LOCATIONS.filter(
      (loc) =>
        loc.searchTerms.some((term) => term.includes(q)) ||
        loc.city.toLowerCase().includes(q) ||
        loc.code.toLowerCase().includes(q) ||
        loc.country.toLowerCase().includes(q),
    ).slice(0, limit);
  }

  buildLocationCode(location: string, fallback: string): string {
    const normalized = location.trim().toLowerCase();
    if (normalized.includes('brussels')) return 'BRU';
    if (normalized.includes('los angeles') || normalized.includes('lax')) return 'LAX';
    if (normalized.includes('new york') || normalized.includes('jfk')) return 'JFK';
    if (normalized.includes('chicago') || normalized.includes('ord')) return 'ORD';
    if (normalized.includes('atlanta') || normalized.includes('atl')) return 'ATL';
    if (normalized.includes('amsterdam') || normalized.includes('ams')) return 'AMS';
    if (normalized.includes('dallas') || normalized.includes('dfw')) return 'DFW';

    const letters = location.replace(/[^A-Za-z]/g, '').slice(0, 3).toUpperCase();
    return letters || fallback;
  }
}
