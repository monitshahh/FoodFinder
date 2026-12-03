// Empty state for the home screen: a printed-menu card of one-click searches.
// The dot leader joins each city to its state, the way a menu joins a dish to its price.
const PLACES = [
  { query: 'New Brunswick, NJ', region: 'New Jersey' },
  { query: 'Austin, TX', region: 'Texas' },
  { query: 'Chicago, IL', region: 'Illinois' },
  { query: 'New Orleans, LA', region: 'Louisiana' },
  { query: 'Portland, OR', region: 'Oregon' },
  { query: 'San Francisco, CA', region: 'California' },
];

export default function MenuBoard({ onChoose }) {
  return (
    <section className="wrap section" aria-labelledby="menu-title">
      <div className="menu-card">
        <h2 id="menu-title" className="menu-card__title">
          Not sure where to start?
        </h2>
        <p className="menu-card__note">Pick a city to see what is nearby, or type your own above.</p>
        <ul className="menu-card__list">
          {PLACES.map(({ query, region }) => (
            <li key={query}>
              <button type="button" className="menu-line" onClick={() => onChoose(query)}>
                <span className="menu-line__name">{query.split(',')[0]}</span>
                <span className="leader" aria-hidden="true" />
                <span className="menu-line__region">{region}</span>
              </button>
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}
