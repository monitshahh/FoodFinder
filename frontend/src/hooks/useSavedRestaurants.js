import { useCallback, useEffect, useState } from 'react';

const STORAGE_KEY = 'foodfinder.saved.v1';

function load() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY));
    return Array.isArray(parsed) ? parsed.filter((item) => item && item.id && item.name) : [];
  } catch {
    return []; // storage unavailable or corrupted: start empty instead of crashing
  }
}

/**
 * Saved restaurants persisted in localStorage. Whole restaurant objects are stored
 * so the Saved page works without searching again.
 */
export function useSavedRestaurants() {
  const [saved, setSaved] = useState(load);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(saved));
    } catch {
      // private mode or quota exceeded: saving still works for this session
    }
  }, [saved]);

  const isSaved = useCallback((id) => saved.some((item) => item.id === id), [saved]);

  const toggleSaved = useCallback((restaurant) => {
    setSaved((current) =>
      current.some((item) => item.id === restaurant.id)
        ? current.filter((item) => item.id !== restaurant.id)
        : [{ ...restaurant, distanceMeters: null }, ...current] // distance was relative to one search, so drop it
    );
  }, []);

  return { saved, isSaved, toggleSaved };
}
