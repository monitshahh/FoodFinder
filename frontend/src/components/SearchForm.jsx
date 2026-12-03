import { useRef, useState } from 'react';

/**
 * Location input plus the "use my location" option.
 * Validation and geolocation errors are shown inline; the search itself lives in useRestaurantSearch.
 */
export default function SearchForm({ text, onTextChange: setText, onSearchText, onSearchCoords, busy }) {
  const [message, setMessage] = useState('');
  const inputRef = useRef(null);

  const handleSubmit = (event) => {
    event.preventDefault();
    const trimmed = text.trim();
    if (trimmed.length < 2) {
      setMessage('Enter a city, ZIP code or address.');
      inputRef.current?.focus(); // move focus to the field that needs fixing
      return;
    }
    setMessage('');
    onSearchText(trimmed);
  };

  const handleUseLocation = () => {
    if (!('geolocation' in navigator)) {
      setMessage('Your browser does not support location. Enter a city or ZIP code instead.');
      return;
    }
    setMessage('Finding your location…');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setMessage('');
        setText('');
        onSearchCoords(coords.latitude, coords.longitude, 'Your location');
      },
      (error) => {
        setMessage(
          error.code === error.PERMISSION_DENIED
            ? 'Location access was blocked. Enter a city or ZIP code instead, or allow location in your browser settings.'
            : 'We could not determine your location. Enter a city or ZIP code instead.'
        );
      },
      { timeout: 10000, maximumAge: 5 * 60 * 1000 }
    );
  };

  return (
    <form className="search-form" onSubmit={handleSubmit} noValidate>
      <div className="field field--grow">
        <label htmlFor="location">City, ZIP code or address</label>
        <input
          id="location"
          name="location"
          ref={inputRef}
          type="search"
          autoComplete="off"
          spellCheck={false}
          placeholder="e.g. New Brunswick, NJ or 08901…"
          value={text}
          onChange={(event) => setText(event.target.value)}
          aria-describedby="location-message"
          aria-invalid={message.startsWith('Enter')}
        />
      </div>
      <button type="submit" className="btn btn--primary" disabled={busy}>
        {busy ? 'Searching…' : 'Find restaurants'}
      </button>
      <button type="button" className="btn" onClick={handleUseLocation} disabled={busy}>
        Use my location
      </button>
      <p id="location-message" className="form-message" role="status">
        {message}
      </p>
    </form>
  );
}
