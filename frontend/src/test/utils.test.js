import { describe, expect, it } from 'vitest';
import { filterAndSort, formatDistance, pickRandom, safeWebsite, directionsUrl, milesToMeters } from '../utils/restaurants';
import { fixtureRestaurants as list } from './fixtures';

describe('filterAndSort', () => {
  it('sorts by distance with unknown distances last', () => {
    expect(filterAndSort(list, { sort: 'distance' }).map((r) => r.id)).toEqual(['fx-2', 'fx-1', 'fx-3']);
  });

  it('sorts by name', () => {
    expect(filterAndSort(list, { sort: 'name' }).map((r) => r.name)).toEqual(['Alpha Pizza', 'Mid Tacos', 'Zed Noodle Bar']);
  });

  it('filters by name case-insensitively and combines with sorting', () => {
    expect(filterAndSort(list, { name: ' TACOS ' }).map((r) => r.id)).toEqual(['fx-3']);
    expect(filterAndSort(list, { name: 'o', sort: 'name' }).map((r) => r.name)).toEqual(['Mid Tacos', 'Zed Noodle Bar']);
    expect(filterAndSort(list, { name: 'nothing matches' })).toEqual([]);
  });

  it('does not mutate its input', () => {
    const copy = [...list];
    filterAndSort(list, { sort: 'name' });
    expect(list).toEqual(copy);
  });
});

describe('pickRandom', () => {
  it('returns null for an empty list', () => expect(pickRandom([])).toBeNull());
  it('uses the injected random source', () => {
    expect(pickRandom(list, () => 0).id).toBe('fx-1');
    expect(pickRandom(list, () => 0.99).id).toBe('fx-3');
  });
});

describe('formatting helpers', () => {
  it('formats distance in miles and handles missing values', () => {
    expect(formatDistance(1609.34)).toBe('1.0 mi');
    expect(formatDistance(50)).toBe('160 ft');
    expect(formatDistance(null)).toBeNull();
  });

  it('only allows http(s) websites', () => {
    expect(safeWebsite('https://example.com/menu')).toBe('https://example.com/menu');
    expect(safeWebsite('javascript:alert(1)')).toBeNull();
    expect(safeWebsite('not a url')).toBeNull();
  });

  it('builds a directions link and converts miles', () => {
    expect(directionsUrl({ lat: 1, lon: 2 })).toContain('destination=1,2');
    expect(milesToMeters(1)).toBe(1609);
  });
});
