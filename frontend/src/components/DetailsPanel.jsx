import { useEffect, useRef, useState } from 'react';
import { getRestaurantDetails } from '../services/api';
import { directionsUrl, formatDistance, phoneHref, safeWebsite } from '../utils/restaurants';

/**
 * Modal with everything we know about one restaurant. The basics come from the search result;
 * phone, website and hours are fetched on open (they cost an extra API credit, so only on demand)
 * and are shown only when the map data actually contains them.
 */
export default function DetailsPanel({ restaurant, saved, returnFocusTo, onToggleSaved, onClose, onPickAgain }) {
  const [details, setDetails] = useState(null);
  const [detailsState, setDetailsState] = useState('loading'); // loading | ready | missing | error
  const dialogRef = useRef(null);

  // Load extra details, cancelling if the panel closes or switches restaurant.
  useEffect(() => {
    const controller = new AbortController();
    setDetails(null);
    setDetailsState('loading');
    getRestaurantDetails(restaurant.id, controller.signal)
      .then((data) => {
        setDetails(data);
        setDetailsState('ready');
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setDetailsState(err.status === 404 ? 'missing' : 'error');
      });
    return () => controller.abort();
  }, [restaurant.id]);

  // Basic dialog behavior: focus on open, Escape to close, restore focus on close.
  useEffect(() => {
    const previouslyFocused = returnFocusTo || document.activeElement;
    dialogRef.current?.focus();
    const onKey = (event) => {
      if (event.key === 'Escape') return onClose();
      if (event.key !== 'Tab' || !dialogRef.current) return;
      // Keep Tab inside the dialog: wrap from the last control to the first and back.
      const controls = dialogRef.current.querySelectorAll('a[href], button:not([disabled])');
      if (!controls.length) return;
      const first = controls[0];
      const last = controls[controls.length - 1];
      const active = document.activeElement;
      if (event.shiftKey && (active === first || active === dialogRef.current)) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && active === last) {
        event.preventDefault();
        first.focus();
      }
    };
    // Safety net for browsers whose Tab order differs (Safari skips links): if focus ever lands outside the dialog,
    // pull it back in, to the last control when the user was tabbing backwards.
    let shiftHeld = false;
    const trackShift = (event) => {
      shiftHeld = event.shiftKey;
    };
    const onFocusIn = (event) => {
      const dialog = dialogRef.current;
      if (!dialog || dialog.contains(event.target)) return;
      const controls = dialog.querySelectorAll('a[href], button:not([disabled])');
      (shiftHeld ? controls[controls.length - 1] : controls[0])?.focus();
    };
    document.addEventListener('keydown', trackShift, true);
    document.addEventListener('focusin', onFocusIn);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', trackShift, true);
      document.removeEventListener('focusin', onFocusIn);
      document.removeEventListener('keydown', onKey);
      previouslyFocused?.focus?.();
    };
  }, [onClose, returnFocusTo]);

  const website = safeWebsite(details?.website);
  const distance = formatDistance(restaurant.distanceMeters);
  const services = details
    ? [
        details.takeaway && 'Takeaway',
        details.delivery && 'Delivery',
        details.outdoorSeating && 'Outdoor seating',
        details.wheelchair && 'Wheelchair accessible',
      ].filter(Boolean)
    : [];
  const hasExtraInfo = Boolean(details?.phone || website || details?.openingHours || services.length);
  let statusMessage = '';
  if (detailsState === 'loading') statusMessage = 'Loading more details…';
  else if (detailsState === 'error') statusMessage = 'Extra details could not be loaded right now.';
  else if (detailsState === 'missing' || !hasExtraInfo) {
    statusMessage = 'No phone, website or hours are listed for this place.';
  }
  const diets = [restaurant.vegan && 'Vegan options', restaurant.vegetarian && 'Vegetarian options'].filter(Boolean);

  return (
    <div className="overlay" onClick={onClose}>
      <div
        className="dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialog-title"
        tabIndex={-1}
        ref={dialogRef}
        onClick={(event) => event.stopPropagation()}
      >
        {onPickAgain && <p className="pick-label">Your pick</p>}
        <h2 id="dialog-title">{restaurant.name}</h2>
        <p className="row__meta">
          {[restaurant.cuisines.join(', ') || 'Restaurant', distance && `${distance} away`].filter(Boolean).join(', ')}
        </p>

        <dl className="facts">
          {restaurant.address && (
            <>
              <dt>Address</dt>
              <dd>{restaurant.address}</dd>
            </>
          )}
          {diets.length > 0 && (
            <>
              <dt>Diet</dt>
              <dd>{diets.join(', ')}</dd>
            </>
          )}
          {details?.phone && (
            <>
              <dt>Phone</dt>
              <dd>
                <a href={phoneHref(details.phone)}>{details.phone}</a>
              </dd>
            </>
          )}
          {website && (
            <>
              <dt>Website</dt>
              <dd>
                <a href={website} target="_blank" rel="noopener noreferrer">
                  {new URL(website).hostname.replace(/^www\./, '')}
                </a>
              </dd>
            </>
          )}
          {details?.openingHours && (
            <>
              <dt>Hours</dt>
              <dd>
                <code>{details.openingHours}</code>
              </dd>
            </>
          )}
          {services.length > 0 && (
            <>
              <dt>Services</dt>
              <dd>{services.join(', ')}</dd>
            </>
          )}
        </dl>

        <p className="note" role="status">
          {statusMessage}
        </p>
        <p className="note">Details come from OpenStreetMap contributors and may be incomplete or out of date.</p>

        <div className="dialog__actions">
          <a className="btn btn--primary" href={directionsUrl(restaurant)} target="_blank" rel="noopener noreferrer">
            Get directions
          </a>
          <button type="button" className="btn" aria-pressed={saved} onClick={() => onToggleSaved(restaurant)}>
            {saved ? 'Saved' : 'Save'}
          </button>
          {onPickAgain && (
            <button type="button" className="btn" onClick={onPickAgain}>
              Pick again
            </button>
          )}
          <button type="button" className="btn btn--link" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
