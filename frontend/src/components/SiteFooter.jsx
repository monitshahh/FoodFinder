// Attribution is required by the data and map providers, so it lives in the footer on every page.
export default function SiteFooter() {
  return (
    <footer className="site-footer">
      <div className="wrap">
        <p>
          Restaurant data &copy;{' '}
          <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">
            OpenStreetMap contributors
          </a>
          , served by{' '}
          <a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">
            Geoapify
          </a>
          . Map tiles &copy; OpenStreetMap.
        </p>
        <p>FoodFinder is a portfolio project by Monit Shah.</p>
      </div>
    </footer>
  );
}
