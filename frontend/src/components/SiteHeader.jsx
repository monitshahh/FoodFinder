export default function SiteHeader({ view, onChangeView, savedCount }) {
  return (
    <header className="site-header">
      <div className="wrap bar">
        <a
          className="logo"
          translate="no"
          href="/"
          aria-label="FoodFinder home"
          onClick={(event) => {
            event.preventDefault();
            onChangeView('explore');
          }}
        >
          Food<span>Finder</span>
        </a>
        <nav aria-label="Main">
          <ul className="nav-list">
            <li>
              <button type="button" aria-current={view === 'explore' ? 'page' : undefined} onClick={() => onChangeView('explore')}>
                Explore
              </button>
            </li>
            <li>
              <button type="button" aria-current={view === 'saved' ? 'page' : undefined} onClick={() => onChangeView('saved')}>
                Saved{savedCount > 0 && <span className="nav-count"> ({savedCount})</span>}
              </button>
            </li>
          </ul>
        </nav>
      </div>
    </header>
  );
}
