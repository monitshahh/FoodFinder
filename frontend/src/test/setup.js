import '@testing-library/jest-dom/vitest';
import { afterEach, beforeEach } from 'vitest';
import { cleanup } from '@testing-library/react';

// Newer Node versions ship their own global `localStorage` that can shadow jsdom's,
// so tests install a small in-memory implementation to behave the same everywhere.
function createMemoryStorage() {
  let data = {};
  return {
    getItem: (key) => (key in data ? data[key] : null),
    setItem: (key, value) => {
      data[key] = String(value);
    },
    removeItem: (key) => {
      delete data[key];
    },
    clear: () => {
      data = {};
    },
  };
}

beforeEach(() => {
  Object.defineProperty(globalThis, 'localStorage', { value: createMemoryStorage(), configurable: true });
});

afterEach(() => {
  cleanup();
});
