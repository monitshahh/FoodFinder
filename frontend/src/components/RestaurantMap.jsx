import { useEffect, useState } from 'react';
import L from 'leaflet';
import { CircleMarker, MapContainer, TileLayer, Tooltip, useMap, useMapEvents } from 'react-leaflet';
import 'leaflet/dist/leaflet.css';

const SEARCH_AREA_THRESHOLD_M = 400; // show "Search this area" only after a real pan

// Fits the map to the search circle whenever a new search center arrives.
function FitToSearch({ center, radiusMeters, visible }) {
  const map = useMap();
  useEffect(() => {
    map.invalidateSize(); // the container may have been hidden (mobile List/Map toggle)
    map.fitBounds(L.latLng(center.lat, center.lon).toBounds(radiusMeters * 2), { animate: false });
  }, [map, center, radiusMeters, visible]);
  return null;
}

function PanToSelected({ restaurant }) {
  const map = useMap();
  useEffect(() => {
    if (restaurant && !map.getBounds().contains([restaurant.lat, restaurant.lon])) {
      map.panTo([restaurant.lat, restaurant.lon]);
    }
  }, [map, restaurant]);
  return null;
}

function MoveWatcher({ searchCenter, onMovedAway }) {
  const map = useMap();
  useMapEvents({
    moveend: () => {
      const moved = map.distance(map.getCenter(), [searchCenter.lat, searchCenter.lon]);
      onMovedAway(moved > SEARCH_AREA_THRESHOLD_M ? map.getCenter() : null);
    },
  });
  return null;
}

/**
 * Leaflet map with one marker per restaurant. Markers are plain circles (no image assets),
 * and the selected restaurant is drawn larger and filled. Tiles come from OpenStreetMap.
 */
export default function RestaurantMap({ center, radiusMeters, restaurants, selectedId, onSelect, onSearchArea, visible }) {
  const [movedTo, setMovedTo] = useState(null);
  const selected = restaurants.find((r) => r.id === selectedId) || null;

  // A new search resets the "moved away" state.
  useEffect(() => setMovedTo(null), [center]);

  return (
    <div className="map-wrap">
      <MapContainer center={[center.lat, center.lon]} zoom={14} scrollWheelZoom className="map">
        <TileLayer
          url="https://tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
          maxZoom={19}
        />
        <FitToSearch center={center} radiusMeters={radiusMeters} visible={visible} />
        <PanToSelected restaurant={selected} />
        <MoveWatcher searchCenter={center} onMovedAway={setMovedTo} />

        <CircleMarker
          center={[center.lat, center.lon]}
          radius={6}
          pathOptions={{ color: '#2a2623', weight: 2, fillColor: '#faf5ec', fillOpacity: 1 }}
          interactive={false}
        />

        {restaurants.map((r) => {
          const isSelected = r.id === selectedId;
          return (
            <CircleMarker
              key={r.id}
              center={[r.lat, r.lon]}
              radius={isSelected ? 10 : 7}
              pathOptions={{
                color: '#7d2517',
                weight: isSelected ? 3 : 1.5,
                fillColor: '#c2412d',
                fillOpacity: isSelected ? 1 : 0.75,
              }}
              eventHandlers={{ click: () => onSelect(r.id) }}
            >
              <Tooltip>{r.name}</Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {movedTo && (
        <button type="button" className="btn btn--primary map-search" onClick={() => onSearchArea(movedTo.lat, movedTo.lng)}>
          Search this area
        </button>
      )}
    </div>
  );
}
