import { lazy, Suspense, useCallback, useMemo, useState } from 'react';
import SiteHeader from './components/SiteHeader';
import SiteFooter from './components/SiteFooter';
import SearchForm from './components/SearchForm';
import Filters from './components/Filters';
import ResultsList from './components/ResultsList';
import DetailsPanel from './components/DetailsPanel';
import SavedList from './components/SavedList';
import MenuBoard from './components/MenuBoard';
import { useRestaurantSearch, DEFAULT_FILTERS } from './hooks/useRestaurantSearch';
import { useSavedRestaurants } from './hooks/useSavedRestaurants';
import { filterAndSort, milesToMeters, pickRandom } from './utils/restaurants';

// Leaflet is the heaviest dependency and is only needed after a search, so it loads as a separate chunk.
const RestaurantMap = lazy(() => import('./components/RestaurantMap'));

// The backend asks the provider for at most this many places per search (see providers/geoapify.js).
const RESULT_CAP = 60;

export default function App() {
  const search = useRestaurantSearch();
  const { saved, isSaved, toggleSaved } = useSavedRestaurants();

  const [view, setView] = useState('explore'); // 'explore' | 'saved'
  const [mobilePane, setMobilePane] = useState('list'); // 'list' | 'map' (small screens only)
  const [query, setQuery] = useState(''); // the location text box
  const [name, setName] = useState('');
  const [sort, setSort] = useState('distance');
  const [selectedId, setSelectedId] = useState(null);
  const [panel, setPanel] = useState(null); // { restaurant, fromPick, trigger }
  const [pickNotice, setPickNotice] = useState('');

  const { center, filters, status, error } = search;
  const busy = status === 'locating' || status === 'loading';

  // Name search and sorting are applied client-side to what the server returned.
  const visible = useMemo(() => filterAndSort(search.restaurants, { name, sort }), [search.restaurants, name, sort]);

  const filtersAreDefault =
    name === '' &&
    sort === 'distance' &&
    filters.cuisine === DEFAULT_FILTERS.cuisine &&
    filters.diet === DEFAULT_FILTERS.diet &&
    filters.radiusMiles === DEFAULT_FILTERS.radiusMiles;

  const clearFilters = () => {
    setName('');
    setSort('distance');
    search.resetFilters();
  };

  // Random pick uses the list the user currently sees, so every active filter applies.
  const pick = useCallback(
    (excludeId) => {
      const pool = visible.length > 1 ? visible.filter((r) => r.id !== excludeId) : visible;
      const chosen = pickRandom(pool);
      if (!chosen) {
        setPickNotice('There are no restaurants to pick from. Try widening the distance or clearing filters.');
        return;
      }
      setPickNotice('');
      setSelectedId(chosen.id);
      setPanel({ restaurant: chosen, fromPick: true });
    },
    [visible]
  );

  const closePanel = useCallback(() => setPanel(null), []);
  // `trigger` is the button that opened the panel. Safari does not focus buttons on click, so focus cannot be restored from document.activeElement.
  const openDetails = (restaurant, trigger) => setPanel({ restaurant, fromPick: false, trigger });

  const searchNewPlace = (fn) => (...args) => {
    setSelectedId(null);
    setPickNotice('');
    setMobilePane('list');
    fn(...args);
  };

  const hasSearched = Boolean(center);

  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <SiteHeader view={view} onChangeView={setView} savedCount={saved.length} />

      <main id="main" tabIndex={-1}>
        {view === 'saved' ? (
          <div className="wrap section">
            <SavedList
              saved={saved}
              onOpenDetails={openDetails}
              onToggleSaved={toggleSaved}
              onFindRestaurants={() => setView('explore')}
            />
          </div>
        ) : (
          <>
            <section className={`intro${hasSearched ? ' intro--compact' : ''}`} aria-labelledby="intro-title">
              <div className="wrap">
                <h1 id="intro-title">Where should you eat?</h1>
                <p className="lede">
                  Search a city or ZIP code, narrow by cuisine and distance, then browse the map, save favorites or let
                  FoodFinder pick for you.
                </p>
                <SearchForm
                  text={query}
                  onTextChange={setQuery}
                  onSearchText={searchNewPlace(search.searchText)}
                  onSearchCoords={searchNewPlace(search.searchCoords)}
                  busy={busy}
                />
              </div>
            </section>

            {!hasSearched && status === 'idle' && (
              <MenuBoard
                onChoose={(place) => {
                  setQuery(place);
                  searchNewPlace(search.searchText)(place);
                }}
              />
            )}

            {(hasSearched || status === 'error' || status === 'locating') && (
              <section className="wrap section" aria-label="Search results">
                <h2 className="visually-hidden">Results</h2>
                {hasSearched && (
                  <Filters
                    filters={filters}
                    onFilterChange={search.updateFilters}
                    name={name}
                    onNameChange={setName}
                    sort={sort}
                    onSortChange={setSort}
                    onClear={clearFilters}
                    isDefault={filtersAreDefault}
                  />
                )}

                <div className="results-bar">
                  <p className="count" role="status" aria-live="polite">
                    {status === 'locating' && 'Finding that location…'}
                    {status === 'loading' && 'Searching for restaurants…'}
                    {status === 'success' &&
                      `${visible.length} ${visible.length === 1 ? 'restaurant' : 'restaurants'} near ${center.label}`}
                  </p>
                  {hasSearched && (
                    <button type="button" className="btn" onClick={() => pick(panel?.restaurant.id)} disabled={busy}>
                      Can&apos;t decide? Pick a restaurant
                    </button>
                  )}
                </div>
                {status === 'success' && search.restaurants.length >= RESULT_CAP && (
                  <p className="note">
                    Showing the nearest {RESULT_CAP} places. Lower the distance, add a cuisine, or pan the map and choose
                    Search this area to see others.
                  </p>
                )}
                {pickNotice && (
                  <p className="notice" role="alert">
                    {pickNotice}
                  </p>
                )}

                {status === 'error' && (
                  <div className="notice notice--error" role="alert">
                    <p>{error}</p>
                    {center && (
                      <button type="button" className="btn btn--small" onClick={search.retry}>
                        Try again
                      </button>
                    )}
                  </div>
                )}

                {status === 'success' && search.restaurants.length === 0 && (
                  <div className="notice">
                    <p>
                      No restaurants found within {filters.radiusMiles} {filters.radiusMiles === 1 ? 'mile' : 'miles'} of{' '}
                      {center.label}
                      {filters.cuisine || filters.diet ? ' with those filters' : ''}. Map data can be sparse in some
                      areas.
                    </p>
                    <button type="button" className="btn btn--small" onClick={clearFilters} disabled={filtersAreDefault}>
                      Clear filters
                    </button>
                  </div>
                )}

                {status === 'success' && search.restaurants.length > 0 && visible.length === 0 && (
                  <div className="notice">
                    <p>No restaurant names match &ldquo;{name}&rdquo;.</p>
                    <button type="button" className="btn btn--small" onClick={() => setName('')}>
                      Clear name search
                    </button>
                  </div>
                )}

                {hasSearched && (
                  <>
                    <div className="pane-toggle" role="group" aria-label="Show">
                      <button type="button" aria-pressed={mobilePane === 'list'} onClick={() => setMobilePane('list')}>
                        List
                      </button>
                      <button type="button" aria-pressed={mobilePane === 'map'} onClick={() => setMobilePane('map')}>
                        Map
                      </button>
                    </div>

                    <div className={`split split--${mobilePane}`}>
                      <div className="split__list">
                        <ResultsList
                          restaurants={visible}
                          selectedId={selectedId}
                          isSaved={isSaved}
                          onSelect={setSelectedId}
                          onOpenDetails={openDetails}
                          onToggleSaved={toggleSaved}
                        />
                      </div>
                      <div className="split__map">
                        <Suspense fallback={<p className="map-loading" role="status">Loading map…</p>}>
                          <RestaurantMap
                            center={center}
                            radiusMeters={milesToMeters(filters.radiusMiles)}
                            restaurants={visible}
                            selectedId={selectedId}
                            onSelect={setSelectedId}
                            onSearchArea={searchNewPlace((lat, lon) => search.searchCoords(lat, lon, 'the map area'))}
                            visible={mobilePane === 'map'}
                          />
                        </Suspense>
                      </div>
                    </div>
                  </>
                )}
              </section>
            )}
          </>
        )}
      </main>

      <SiteFooter />

      {panel && (
        <DetailsPanel
          key={panel.restaurant.id}
          restaurant={panel.restaurant}
          returnFocusTo={panel.trigger}
          saved={isSaved(panel.restaurant.id)}
          onToggleSaved={toggleSaved}
          onClose={closePanel}
          onPickAgain={panel.fromPick ? () => pick(panel.restaurant.id) : undefined}
        />
      )}
    </>
  );
}
