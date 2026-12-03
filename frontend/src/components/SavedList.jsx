import { RestaurantRow } from './ResultsList';

export default function SavedList({ saved, onOpenDetails, onToggleSaved, onFindRestaurants }) {
  return (
    <>
      <h1 className="page-title">Saved restaurants</h1>
      {saved.length === 0 ? (
        <div className="notice">
          <p>You haven&apos;t saved any restaurants yet. Use Save on a search result and it will appear here.</p>
          <button type="button" className="btn btn--primary btn--small" onClick={onFindRestaurants}>
            Find restaurants
          </button>
        </div>
      ) : (
        <>
          <p className="count">
            {saved.length} saved {saved.length === 1 ? 'restaurant' : 'restaurants'}. Stored in this browser only.
          </p>
          <h2 className="visually-hidden">Your saved list</h2>
          <ul className="results results--saved" aria-label="Saved restaurants">
            {saved.map((restaurant) => (
              <RestaurantRow
                key={restaurant.id}
                restaurant={restaurant}
                saved
                removeOnly
                onOpenDetails={onOpenDetails}
                onToggleSaved={onToggleSaved}
              />
            ))}
          </ul>
        </>
      )}
    </>
  );
}
