// Integration tests for the whole app. The API module is mocked with FIXTURE data (not live restaurants)
// and the Leaflet map is replaced by a stub because jsdom cannot render real maps.
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import * as api from '../services/api';
import { fixtureRestaurants } from './fixtures';

vi.mock('../services/api', () => ({
  geocode: vi.fn(),
  searchRestaurants: vi.fn(),
  getRestaurantDetails: vi.fn(),
  ApiError: class ApiError extends Error {},
}));
vi.mock('../components/RestaurantMap', () => ({ default: () => <div data-testid="map" /> }));

async function searchFor(user, text = 'Testville') {
  await user.type(screen.getByLabelText(/city, zip code or address/i), text);
  await user.click(screen.getByRole('button', { name: 'Find restaurants' }));
}

const resultNames = () => within(screen.getByRole('list', { name: 'Restaurants' })).getAllByRole('heading', { level: 3 }).map((h) => h.textContent);

beforeEach(() => {
  vi.resetAllMocks();
  api.geocode.mockResolvedValue({ lat: 40.5, lon: -74.4, label: 'Testville' });
  api.searchRestaurants.mockResolvedValue(fixtureRestaurants);
  api.getRestaurantDetails.mockResolvedValue({ phone: '+1 555 0100', website: 'https://example.com', openingHours: 'Mo-Su 09:00-17:00' });
});

describe('FoodFinder app', () => {
  it('validates empty input without calling the API', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Find restaurants' }));
    expect(screen.getByText('Enter a city, ZIP code or address.')).toBeInTheDocument();
    expect(api.geocode).not.toHaveBeenCalled();
  });

  it('searches, shows results sorted by distance, and shows the count', async () => {
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user);
    expect(await screen.findByText('3 restaurants near Testville')).toBeInTheDocument();
    expect(resultNames()).toEqual(['Alpha Pizza', 'Zed Noodle Bar', 'Mid Tacos']);
    expect(api.searchRestaurants).toHaveBeenCalledWith(expect.objectContaining({ lat: 40.5, lon: -74.4, radiusMeters: 3219 }), expect.any(AbortSignal));
  });

  it('sends cuisine and diet filters to the API together and can clear them', async () => {
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user);
    await screen.findByText(/restaurants near/);

    await user.selectOptions(screen.getByLabelText('Cuisine'), 'italian');
    await user.selectOptions(screen.getByLabelText('Diet'), 'vegetarian');
    await waitFor(() =>
      expect(api.searchRestaurants).toHaveBeenLastCalledWith(
        expect.objectContaining({ cuisine: 'italian', diet: 'vegetarian' }),
        expect.any(AbortSignal)
      )
    );

    await user.click(screen.getByRole('button', { name: 'Clear filters' }));
    await waitFor(() =>
      expect(api.searchRestaurants).toHaveBeenLastCalledWith(expect.objectContaining({ cuisine: '', diet: '' }), expect.any(AbortSignal))
    );
  });

  it('filters by name and sorts by name in the browser', async () => {
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user);
    await screen.findByText(/restaurants near/);

    await user.selectOptions(screen.getByLabelText('Sort by'), 'name');
    expect(resultNames()).toEqual(['Alpha Pizza', 'Mid Tacos', 'Zed Noodle Bar']);

    await user.type(screen.getByLabelText('Name contains'), 'taco');
    expect(resultNames()).toEqual(['Mid Tacos']);
  });

  it('shows an empty state with a way to recover', async () => {
    api.searchRestaurants.mockResolvedValue([]);
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user);
    expect(await screen.findByText(/No restaurants found within 2 miles of Testville/)).toBeInTheDocument();
  });

  it('shows an error from a failed location lookup', async () => {
    api.geocode.mockRejectedValue(new Error("We couldn't find \"zzz\"."));
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user, 'zzz');
    expect(await screen.findByRole('alert')).toHaveTextContent("We couldn't find");
  });

  it('shows a retry button when the restaurant search fails, and recovers', async () => {
    api.searchRestaurants.mockRejectedValueOnce(new Error('The restaurant data service is busy.'));
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user);
    expect(await screen.findByText('The restaurant data service is busy.')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('3 restaurants near Testville')).toBeInTheDocument();
  });

  it('saves restaurants, keeps them after a remount (refresh), and removes them', async () => {
    const user = userEvent.setup();
    const { unmount } = render(<App />);
    await searchFor(user);
    await screen.findByText(/restaurants near/);

    await user.click(screen.getByRole('button', { name: /^Save Alpha Pizza/ }));
    expect(screen.getByRole('button', { name: /Saved \(1\)/ })).toBeInTheDocument();
    unmount();

    render(<App />); // simulates a page refresh: state is rebuilt from localStorage
    await user.click(screen.getByRole('button', { name: /Saved \(1\)/ }));
    const saved = screen.getByRole('list', { name: 'Saved restaurants' });
    expect(within(saved).getByRole('heading', { name: 'Alpha Pizza' })).toBeInTheDocument();

    await user.click(within(saved).getByRole('button', { name: /Remove Alpha Pizza/ }));
    expect(screen.getByText(/You haven't saved any restaurants yet/)).toBeInTheDocument();
  });

  it('shows an empty Saved page for new users', async () => {
    const user = userEvent.setup();
    render(<App />);
    await user.click(screen.getByRole('button', { name: 'Saved' }));
    expect(screen.getByText(/You haven't saved any restaurants yet/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Find restaurants' }));
    expect(screen.getByRole('heading', { name: 'Where should you eat?' })).toBeInTheDocument();
  });

  it('random pick only chooses from the filtered list', async () => {
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user);
    await screen.findByText(/restaurants near/);
    await user.type(screen.getByLabelText('Name contains'), 'pizza');

    for (let i = 0; i < 5; i += 1) {
      await user.click(screen.getByRole('button', { name: /Pick a restaurant/ }));
      expect(await screen.findByRole('dialog')).toHaveTextContent('Alpha Pizza');
      await user.keyboard('{Escape}');
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    }
  });

  it('gives feedback when nothing is eligible for a random pick', async () => {
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user);
    await screen.findByText(/restaurants near/);
    await user.type(screen.getByLabelText('Name contains'), 'zzzz');
    await user.click(screen.getByRole('button', { name: /Pick a restaurant/ }));
    expect(screen.getAllByRole('alert')[0]).toHaveTextContent('no restaurants to pick from');
  });

  it('details dialog shows fetched phone, website and hours, with directions', async () => {
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user);
    await screen.findByText(/restaurants near/);
    await user.click(screen.getByRole('button', { name: /Details for Alpha Pizza/ }));

    const dialog = await screen.findByRole('dialog');
    expect(await within(dialog).findByText('+1 555 0100')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'example.com' })).toHaveAttribute('href', 'https://example.com/');
    expect(within(dialog).getByText('Mo-Su 09:00-17:00')).toBeInTheDocument();
    expect(within(dialog).getByRole('link', { name: 'Get directions' })).toHaveAttribute('href', expect.stringContaining('destination=40.51,-74.41'));
  });

  it('details dialog explains when no extra data exists', async () => {
    api.getRestaurantDetails.mockRejectedValue(Object.assign(new Error('none'), { status: 404 }));
    const user = userEvent.setup();
    render(<App />);
    await searchFor(user);
    await screen.findByText(/restaurants near/);
    await user.click(screen.getByRole('button', { name: /Details for Mid Tacos/ }));
    expect(await screen.findByText(/No phone, website or hours are listed/)).toBeInTheDocument();
  });
});
