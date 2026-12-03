import { useEffect, useRef } from 'react';
import { formatDistance } from '../utils/restaurants';

// One row per restaurant. Shared by the Explore and Saved views.
// `removeOnly` is used by the Saved page, where the only possible action on a row is removing it.
export function RestaurantRow({ restaurant, selected, saved, removeOnly = false, onSelect, onOpenDetails, onToggleSaved }) {
  const { name, cuisines, address, distanceMeters, vegetarian, vegan } = restaurant;
  const rowRef = useRef(null);

  // When a map marker is clicked, bring its row into view.
  useEffect(() => {
    if (selected) rowRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [selected]);

  const distance = formatDistance(distanceMeters);
  const tags = [vegan && 'Vegan options', vegetarian && 'Vegetarian options'].filter(Boolean);

  return (
    <li ref={rowRef} className={`row${selected ? ' row--selected' : ''}`} aria-current={selected ? 'true' : undefined}>
      <div className="row__main">
        <div className="row__head">
          <h3>
            {onSelect ? (
              <button type="button" className="row__name" onClick={() => onSelect(restaurant.id)}>
                {name}
              </button>
            ) : (
              name
            )}
          </h3>
          {distance && (
            <>
              <span className="leader" aria-hidden="true" />
              <span className="row__distance">{distance}</span>
            </>
          )}
        </div>
        <p className="row__meta">{cuisines.join(', ') || 'Restaurant'}</p>
        {address && <p className="row__address">{address}</p>}
        {tags.length > 0 && <p className="row__tags">{tags.join(', ')}</p>}
      </div>
      <div className="row__actions">
        <button type="button" className="btn btn--small" onClick={(event) => onOpenDetails(restaurant, event.currentTarget)}>
          Details<span className="visually-hidden"> for {name}</span>
        </button>
        <button
          type="button"
          className="btn btn--small"
          aria-pressed={removeOnly ? undefined : saved}
          onClick={() => onToggleSaved(restaurant)}
        >
          {removeOnly ? 'Remove' : saved ? 'Saved' : 'Save'}
          <span className="visually-hidden"> {name}</span>
        </button>
      </div>
    </li>
  );
}

export default function ResultsList({ restaurants, selectedId, isSaved, onSelect, onOpenDetails, onToggleSaved }) {
  return (
    <ul className="results" aria-label="Restaurants">
      {restaurants.map((restaurant) => (
        <RestaurantRow
          key={restaurant.id}
          restaurant={restaurant}
          selected={restaurant.id === selectedId}
          saved={isSaved(restaurant.id)}
          onSelect={onSelect}
          onOpenDetails={onOpenDetails}
          onToggleSaved={onToggleSaved}
        />
      ))}
    </ul>
  );
}
