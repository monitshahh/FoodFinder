import { useState } from 'react';
import { CUISINES, RADIUS_OPTIONS_MILES } from '../utils/restaurants';

/**
 * Cuisine, distance and diet are sent to the server (they change which places come back).
 * Name search and sorting only rearrange the results already loaded.
 */
export default function Filters({ filters, onFilterChange, name, onNameChange, sort, onSortChange, onClear, isDefault }) {
  // Collapsed by default on phones so the results stay near the top of the screen.
  const [open, setOpen] = useState(() => window.matchMedia?.('(min-width: 52rem)').matches ?? true);

  return (
    <details className="filters" open={open} onToggle={(event) => setOpen(event.currentTarget.open)}>
      <summary>Filters</summary>
      <div className="filters__grid">
        <div className="field">
          <label htmlFor="filter-name">Name contains</label>
          <input id="filter-name" name="name" type="search" autoComplete="off" spellCheck={false} value={name} onChange={(e) => onNameChange(e.target.value)} />
        </div>

        <div className="field">
          <label htmlFor="filter-cuisine">Cuisine</label>
          <select id="filter-cuisine" value={filters.cuisine} onChange={(e) => onFilterChange({ cuisine: e.target.value })}>
            <option value="">Any cuisine</option>
            {CUISINES.map((c) => (
              <option key={c.value} value={c.value}>
                {c.label}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-radius">Within</label>
          <select
            id="filter-radius"
            value={filters.radiusMiles}
            onChange={(e) => onFilterChange({ radiusMiles: Number(e.target.value) })}
          >
            {RADIUS_OPTIONS_MILES.map((miles) => (
              <option key={miles} value={miles}>
                {miles} {miles === 1 ? 'mile' : 'miles'}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-diet">Diet</label>
          <select id="filter-diet" value={filters.diet} onChange={(e) => onFilterChange({ diet: e.target.value })}>
            <option value="">No preference</option>
            <option value="vegetarian">Vegetarian options</option>
            <option value="vegan">Vegan options</option>
          </select>
        </div>

        <div className="field">
          <label htmlFor="filter-sort">Sort by</label>
          <select id="filter-sort" value={sort} onChange={(e) => onSortChange(e.target.value)}>
            <option value="distance">Distance</option>
            <option value="name">Name (A–Z)</option>
          </select>
        </div>

        <button type="button" className="btn btn--link" onClick={onClear} disabled={isDefault}>
          Clear filters
        </button>
      </div>
    </details>
  );
}
