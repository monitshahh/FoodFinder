import { useCallback, useEffect, useRef, useState } from 'react';
import { geocode, searchRestaurants } from '../services/api';
import { milesToMeters } from '../utils/restaurants';

const DEBOUNCE_MS = 300;
export const DEFAULT_FILTERS = { radiusMiles: 2, cuisine: '', diet: '' };

/**
 * Owns the search lifecycle: where we are searching (`center`), the server-side filters,
 * and the resulting restaurants. Changing the center or any filter triggers one debounced request.
 * Older in-flight requests are aborted so a slow response can never overwrite a newer one.
 *
 * status: 'idle' | 'locating' | 'loading' | 'success' | 'error'
 */
export function useRestaurantSearch() {
  const [center, setCenter] = useState(null); // { lat, lon, label }
  const [filters, setFilters] = useState(DEFAULT_FILTERS);
  const [restaurants, setRestaurants] = useState([]);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [retryCount, setRetryCount] = useState(0);
  const geocodeController = useRef(null);

  // Fetch restaurants whenever the center, filters or retry counter change.
  useEffect(() => {
    if (!center) return undefined;
    const controller = new AbortController();

    const timer = setTimeout(async () => {
      setStatus('loading');
      setError('');
      try {
        const list = await searchRestaurants(
          {
            lat: center.lat,
            lon: center.lon,
            radiusMeters: milesToMeters(filters.radiusMiles),
            cuisine: filters.cuisine,
            diet: filters.diet,
          },
          controller.signal
        );
        setRestaurants(list);
        setStatus('success');
      } catch (err) {
        if (err.name === 'AbortError') return; // superseded by a newer request
        setRestaurants([]);
        setError(err.message);
        setStatus('error');
      }
    }, DEBOUNCE_MS);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [center, filters, retryCount]);

  // Turn a typed city / ZIP / address into coordinates, then let the effect above do the search.
  const searchText = useCallback(async (text) => {
    geocodeController.current?.abort();
    const controller = new AbortController();
    geocodeController.current = controller;

    setStatus('locating');
    setError('');
    try {
      const place = await geocode(text, controller.signal);
      setCenter({ lat: place.lat, lon: place.lon, label: place.label });
    } catch (err) {
      if (err.name === 'AbortError') return;
      setError(err.message);
      setStatus('error');
    }
  }, []);

  const searchCoords = useCallback((lat, lon, label) => {
    geocodeController.current?.abort();
    setCenter({ lat, lon, label });
  }, []);

  const updateFilters = useCallback((changes) => setFilters((current) => ({ ...current, ...changes })), []);
  const resetFilters = useCallback(() => setFilters(DEFAULT_FILTERS), []);
  const retry = useCallback(() => setRetryCount((count) => count + 1), []);

  return { center, filters, restaurants, status, error, searchText, searchCoords, updateFilters, resetFilters, retry };
}
