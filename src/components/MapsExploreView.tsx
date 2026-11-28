import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useAdvancedMarkerRef,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  AlertTriangle,
  Bookmark,
  BookmarkCheck,
  Compass,
  Footprints,
  LocateFixed,
  MapPin,
  Navigation,
  Route,
  Search,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { useApp } from '../contexts/AppContext';
import { OutdoorSpotCategory, SavedOutdoorSpot } from '../types/fittrack';
import { Button, SurfaceCard } from './ui/DesignSystem';

const DEFAULT_CENTER: google.maps.LatLngLiteral = { lat: 37.7749, lng: -122.4194 };

interface DiscoveredPlace {
  id: string;
  name: string;
  address: string;
  location: google.maps.LatLngLiteral;
  rating: number | null;
  ratingCount: number | null;
  category: OutdoorSpotCategory;
}

interface ComputedRouteSummary {
  distanceMeters: number;
  durationMillis: number;
  travelMode: 'WALKING' | 'BICYCLING';
  destinationName: string;
}

const CATEGORY_OPTIONS: {
  id: OutdoorSpotCategory;
  label: string;
  query: string;
  pinBg: string;
  pinBorder: string;
}[] = [
  { id: 'gym', label: 'Gyms', query: 'gym fitness center', pinBg: '#10b981', pinBorder: '#065f46' },
  { id: 'park', label: 'Parks', query: 'public park outdoor fitness', pinBg: '#14b8a6', pinBorder: '#115e59' },
  { id: 'trail', label: 'Running Trails', query: 'running trail jogging path', pinBg: '#0ea5e9', pinBorder: '#075985' },
  { id: 'track', label: 'Tracks', query: 'athletic running track', pinBg: '#f59e0b', pinBorder: '#92400e' },
];

const QUOTA_REGEX = /OVER_QUERY_LIMIT|RESOURCE_EXHAUSTED|Quota|429|rate limit|OverQueryLimit/i;

function PlaceMarkerItem({
  place,
  isSelected,
  isSaved,
  onSelect,
  onClose,
  onPlotRoute,
  onToggleSave,
}: {
  place: DiscoveredPlace;
  isSelected: boolean;
  isSaved: boolean;
  onSelect: () => void;
  onClose: () => void;
  onPlotRoute: (place: DiscoveredPlace) => void;
  onToggleSave: (place: DiscoveredPlace) => void;
}) {
  const [markerRef, marker] = useAdvancedMarkerRef();
  const catMeta = CATEGORY_OPTIONS.find((c) => c.id === place.category) ?? CATEGORY_OPTIONS[0];

  return (
    <>
      <AdvancedMarker
        ref={markerRef}
        position={place.location}
        title={place.name}
        onClick={onSelect}
      >
        <Pin
          background={isSelected ? '#ffffff' : catMeta.pinBg}
          borderColor={catMeta.pinBorder}
          glyphColor={isSelected ? '#065f46' : '#04130d'}
          scale={isSelected ? 1.25 : 1.0}
        />
      </AdvancedMarker>

      {isSelected && marker && (
        <InfoWindow anchor={marker} maxWidth={260} onCloseClick={onClose}>
          <div className="p-1 text-[#0D1412] space-y-2">
            <div>
              <div className="font-semibold text-sm leading-snug">{place.name}</div>
              {place.address && (
                <div className="text-xs text-[#495D55] mt-0.5 leading-snug">{place.address}</div>
              )}
              {place.rating !== null && (
                <div className="inline-flex items-center gap-1 text-xs font-mono mt-1 text-emerald-700">
                  <Star className="w-3 h-3 fill-emerald-600 text-emerald-600" />
                  <span>{place.rating.toFixed(1)}</span>
                  {place.ratingCount !== null && (
                    <span className="text-[#556961]">({place.ratingCount})</span>
                  )}
                </div>
              )}
            </div>

            <div className="flex items-center gap-1.5 pt-1">
              <button
                type="button"
                onClick={() => onPlotRoute(place)}
                className="flex-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Route className="w-3.5 h-3.5" />
                <span>Plot Route</span>
              </button>
              <button
                type="button"
                onClick={() => onToggleSave(place)}
                className="px-2.5 py-1.5 rounded-lg border border-black/15 hover:bg-black/5 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
              >
                {isSaved ? (
                  <BookmarkCheck className="w-3.5 h-3.5 text-emerald-700" />
                ) : (
                  <Bookmark className="w-3.5 h-3.5" />
                )}
                <span>{isSaved ? 'Saved' : 'Save'}</span>
              </button>
            </div>
          </div>
        </InfoWindow>
      )}
    </>
  );
}

function OutdoorMapWorkspace({
  onQuotaExceeded,
}: {
  onQuotaExceeded: (reason: string) => void;
}) {
  const { savedPlaces, saveOutdoorSpot, deleteOutdoorSpot } = useApp();
  const map = useMap();
  const placesLib = useMapsLibrary('places');
  const routesLib = useMapsLibrary('routes');

  const [center, setCenter] = useState<google.maps.LatLngLiteral>(DEFAULT_CENTER);
  const [userOrigin, setUserOrigin] = useState<google.maps.LatLngLiteral>(DEFAULT_CENTER);
  const [hasUserLocation, setHasUserLocation] = useState(false);
  const [locating, setLocating] = useState(false);

  const [activeCategory, setActiveCategory] = useState<OutdoorSpotCategory>('gym');
  const [discovered, setDiscovered] = useState<DiscoveredPlace[]>([]);
  const [selectedPlaceId, setSelectedPlaceId] = useState<string | null>(null);
  const [searchingNearby, setSearchingNearby] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Autocomplete state (modern AutocompleteSuggestion + session token)
  const [searchInput, setSearchInput] = useState('');
  const [suggestions, setSuggestions] = useState<google.maps.places.AutocompleteSuggestion[]>([]);
  const [loadingSuggestions, setLoadingSuggestions] = useState(false);
  const sessionTokenRef = useRef<google.maps.places.AutocompleteSessionToken | null>(null);

  // Routes API state
  const [travelMode, setTravelMode] = useState<'WALKING' | 'BICYCLING'>('WALKING');
  const [routeTarget, setRouteTarget] = useState<DiscoveredPlace | null>(null);
  const [routeSummary, setRouteSummary] = useState<ComputedRouteSummary | null>(null);
  const [computingRoute, setComputingRoute] = useState(false);
  const polylinesRef = useRef<google.maps.Polyline[]>([]);

  const clearRoutePolylines = useCallback(() => {
    polylinesRef.current.forEach((p) => p.setMap(null));
    polylinesRef.current = [];
  }, []);

  useEffect(() => {
    return () => {
      clearRoutePolylines();
    };
  }, [clearRoutePolylines]);

  // Debounced AutocompleteSuggestion query (350ms debounce to conserve quota)
  useEffect(() => {
    if (!placesLib) return;
    const trimmed = searchInput.trim();
    if (trimmed.length < 2) {
      setSuggestions([]);
      return;
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      try {
        setLoadingSuggestions(true);
        if (!sessionTokenRef.current) {
          sessionTokenRef.current = new placesLib.AutocompleteSessionToken();
        }
        const res = await placesLib.AutocompleteSuggestion.fetchAutocompleteSuggestions({
          input: trimmed,
          sessionToken: sessionTokenRef.current,
          locationBias: {
            center,
            radius: 15000,
          },
        });
        if (!cancelled) {
          setSuggestions(res.suggestions.slice(0, 5));
        }
      } catch (err) {
        if (!cancelled) {
          const msg = err instanceof Error ? err.message : String(err);
          if (QUOTA_REGEX.test(msg)) {
            onQuotaExceeded(msg);
          }
          setSuggestions([]);
        }
      } finally {
        if (!cancelled) setLoadingSuggestions(false);
      }
    }, 350);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [placesLib, searchInput, center, onQuotaExceeded]);

  // Select an autocomplete suggestion -> fetch minimal Place fields -> reset session token
  const handleSelectSuggestion = useCallback(
    async (suggestion: google.maps.places.AutocompleteSuggestion) => {
      if (!placesLib || !suggestion.placePrediction) return;
      try {
        const place = suggestion.placePrediction.toPlace();
        await place.fetchFields({
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount'],
        });
        sessionTokenRef.current = null;
        setSuggestions([]);
        setSearchInput('');

        if (place.location) {
          const coords: google.maps.LatLngLiteral = {
            lat: place.location.lat(),
            lng: place.location.lng(),
          };
          const item: DiscoveredPlace = {
            id: place.id,
            name: place.displayName || 'Selected location',
            address: place.formattedAddress || '',
            location: coords,
            rating: typeof place.rating === 'number' ? place.rating : null,
            ratingCount: typeof place.userRatingCount === 'number' ? place.userRatingCount : null,
            category: activeCategory,
          };
          setCenter(coords);
          map?.panTo(coords);
          map?.setZoom(14);
          setDiscovered((prev) => [item, ...prev.filter((p) => p.id !== item.id)]);
          setSelectedPlaceId(item.id);
          setStatusMessage(null);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Unable to load place details.';
        if (QUOTA_REGEX.test(msg)) onQuotaExceeded(msg);
        setStatusMessage(msg);
      }
    },
    [placesLib, activeCategory, map, onQuotaExceeded]
  );

  // User-triggered Places API (New) Text Search around current map center
  const searchCategoryInArea = useCallback(
    async (category: OutdoorSpotCategory, targetCenter?: google.maps.LatLngLiteral) => {
      if (!placesLib) return;
      const meta = CATEGORY_OPTIONS.find((c) => c.id === category) ?? CATEGORY_OPTIONS[0];
      const searchPoint =
        targetCenter ??
        (map?.getCenter()
          ? { lat: map.getCenter()!.lat(), lng: map.getCenter()!.lng() }
          : center);

      setActiveCategory(category);
      setSearchingNearby(true);
      setStatusMessage(null);

      try {
        const { places } = await placesLib.Place.searchByText({
          textQuery: meta.query,
          fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount'],
          locationBias: {
            center: searchPoint,
            radius: 5000,
          },
          maxResultCount: 8,
        });

        const parsed: DiscoveredPlace[] = places
          .filter((p) => Boolean(p.id && p.location))
          .map((p) => ({
            id: p.id,
            name: p.displayName || meta.label,
            address: p.formattedAddress || '',
            location: {
              lat: p.location!.lat(),
              lng: p.location!.lng(),
            },
            rating: typeof p.rating === 'number' ? p.rating : null,
            ratingCount: typeof p.userRatingCount === 'number' ? p.userRatingCount : null,
            category,
          }));

        setDiscovered(parsed);
        setSelectedPlaceId(parsed[0]?.id ?? null);
        if (parsed.length === 0) {
          setStatusMessage(`No ${meta.label.toLowerCase()} found in this map area. Pan or search another city.`);
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Places search failed.';
        if (QUOTA_REGEX.test(msg)) {
          onQuotaExceeded(msg);
        }
        setStatusMessage('Unable to fetch nearby places right now. Please try again shortly.');
      } finally {
        setSearchingNearby(false);
      }
    },
    [placesLib, map, center, onQuotaExceeded]
  );

  // Compute route using modern Routes API SDK wrapper (`Route.computeRoutes`)
  const computeRouteTo = useCallback(
    async (destination: DiscoveredPlace, mode: 'WALKING' | 'BICYCLING') => {
      if (!routesLib || !map) return;
      clearRoutePolylines();
      setRouteTarget(destination);
      setComputingRoute(true);
      setStatusMessage(null);

      try {
        const routeApi = (routesLib as unknown as { Route?: { computeRoutes: (req: unknown) => Promise<{ routes?: Array<{ createPolylines: () => google.maps.Polyline[]; viewport?: google.maps.LatLngBounds; distanceMeters?: number; durationMillis?: number }> }> } }).Route;
        if (!routeApi?.computeRoutes) {
          setStatusMessage('Routes library is still initializing. Try again in a moment.');
          setComputingRoute(false);
          return;
        }

        const { routes } = await routeApi.computeRoutes({
          origin: userOrigin,
          destination: destination.location,
          travelMode: mode,
          fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
        });

        if (!routes || routes.length === 0) {
          setRouteSummary(null);
          setStatusMessage('No walkable or cycling route found between these points.');
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline) => {
          polyline.setOptions({
            strokeColor: '#10b981',
            strokeOpacity: 0.92,
            strokeWeight: 6,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, 48);
        }

        setRouteSummary({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
          travelMode: mode,
          destinationName: destination.name,
        });
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Route computation failed.';
        if (QUOTA_REGEX.test(msg)) {
          onQuotaExceeded(msg);
        }
        setRouteSummary(null);
        setStatusMessage('Could not compute route for this destination.');
      } finally {
        setComputingRoute(false);
      }
    },
    [routesLib, map, userOrigin, clearRoutePolylines, onQuotaExceeded]
  );

  // Explicit user-consented geolocation check
  const handleUseMyLocation = () => {
    if (!navigator.geolocation) {
      setStatusMessage('Geolocation is not supported by this browser.');
      return;
    }
    setLocating(true);
    setStatusMessage(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords = { lat: pos.coords.latitude, lng: pos.coords.longitude };
        setCenter(coords);
        setUserOrigin(coords);
        setHasUserLocation(true);
        map?.panTo(coords);
        map?.setZoom(14);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setStatusMessage('Location permission was declined. You can search any city or pan the map manually.');
      },
      { enableHighAccuracy: false, timeout: 8000 }
    );
  };

  // Resolve a Firestore-saved place_id on demand via Places API (New)
  const handleFocusSavedSpot = async (spot: SavedOutdoorSpot) => {
    if (!placesLib) return;
    setStatusMessage(null);
    try {
      const place = new placesLib.Place({ id: spot.placeId });
      await place.fetchFields({
        fields: ['id', 'displayName', 'formattedAddress', 'location', 'rating', 'userRatingCount'],
      });
      if (place.location) {
        const coords = { lat: place.location.lat(), lng: place.location.lng() };
        const hydrated: DiscoveredPlace = {
          id: place.id,
          name: place.displayName || spot.customLabel,
          address: place.formattedAddress || '',
          location: coords,
          rating: typeof place.rating === 'number' ? place.rating : null,
          ratingCount: typeof place.userRatingCount === 'number' ? place.userRatingCount : null,
          category: spot.category,
        };
        setCenter(coords);
        map?.panTo(coords);
        map?.setZoom(15);
        setDiscovered((prev) => [hydrated, ...prev.filter((p) => p.id !== hydrated.id)]);
        setSelectedPlaceId(hydrated.id);
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Unable to resolve saved place.';
      if (QUOTA_REGEX.test(msg)) onQuotaExceeded(msg);
      setStatusMessage('Unable to fetch live details for this saved spot right now.');
    }
  };

  const savedByPlaceId = useMemo(() => {
    const record: Record<string, SavedOutdoorSpot> = {};
    for (const s of savedPlaces) {
      record[s.placeId] = s;
    }
    return record;
  }, [savedPlaces]);

  const handleToggleSavePlace = async (place: DiscoveredPlace) => {
    const existing = savedByPlaceId[place.id];
    if (existing) {
      await deleteOutdoorSpot(existing.id);
    } else {
      await saveOutdoorSpot(place.id, place.name, place.category);
    }
  };

  const handleSwitchTravelMode = (mode: 'WALKING' | 'BICYCLING') => {
    setTravelMode(mode);
    if (routeTarget) {
      void computeRouteTo(routeTarget, mode);
    }
  };

  const routeDistanceKm = routeSummary ? routeSummary.distanceMeters / 1000 : 0;
  const routeMinutes = routeSummary ? Math.max(1, Math.round(routeSummary.durationMillis / 60000)) : 0;
  // Clearly labeled rough estimate: ~58 kcal/km walking/jogging, ~28 kcal/km cycling
  const estimatedKcal = routeSummary
    ? Math.round(routeDistanceKm * (routeSummary.travelMode === 'WALKING' ? 58 : 28))
    : 0;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
      {/* Left 8 cols: Interactive Google Map + Floating Controls */}
      <div className="lg:col-span-8 space-y-4">
        <SurfaceCard className="p-4 space-y-3">
          {/* Search & Location Row */}
          <div className="flex flex-col sm:flex-row gap-2.5">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-[#6B7F77] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="Search a neighborhood, gym, park, or trail..."
                aria-label="Search fitness places"
                className="w-full min-h-[44px] pl-10 pr-9 rounded-xl border border-black/12 dark:border-white/12 bg-[#F7F9F8] dark:bg-[#0D1211] text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500/50"
              />
              {searchInput && (
                <button
                  type="button"
                  aria-label="Clear search"
                  onClick={() => {
                    setSearchInput('');
                    setSuggestions([]);
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 text-[#6B7F77] hover:text-emerald-500 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}

              {suggestions.length > 0 && (
                <ul className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-xl border border-black/12 dark:border-white/12 bg-white dark:bg-[#111716] shadow-xl overflow-hidden divide-y divide-black/6 dark:divide-white/8">
                  {suggestions.map((s, idx) => (
                    <li key={s.placePrediction?.placeId ?? idx}>
                      <button
                        type="button"
                        onClick={() => void handleSelectSuggestion(s)}
                        className="w-full text-left px-3.5 py-2.5 text-sm hover:bg-emerald-500/10 flex items-start gap-2.5 cursor-pointer"
                      >
                        <MapPin className="w-4 h-4 text-emerald-500 shrink-0 mt-0.5" />
                        <span className="truncate">{s.placePrediction?.text.text}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {loadingSuggestions && searchInput.trim().length >= 2 && suggestions.length === 0 && (
                <div className="absolute left-0 right-0 top-[calc(100%+6px)] z-30 rounded-xl border border-black/10 dark:border-white/10 bg-white dark:bg-[#111716] px-3.5 py-2.5 text-xs text-[#6B7F77]">
                  Searching Google Places...
                </div>
              )}
            </div>

            <Button
              variant="secondary"
              size="md"
              onClick={handleUseMyLocation}
              disabled={locating}
              className="shrink-0"
            >
              <LocateFixed className="w-4 h-4" />
              <span>{locating ? 'Locating...' : 'Use My Location'}</span>
            </Button>
          </div>

          {/* Category Discovery Triggers (explicit user click to preserve quota) */}
          <div className="flex flex-wrap items-center gap-2">
            {CATEGORY_OPTIONS.map((cat) => {
              const active = activeCategory === cat.id && discovered.length > 0;
              return (
                <button
                  key={cat.id}
                  type="button"
                  disabled={!placesLib || searchingNearby}
                  onClick={() => void searchCategoryInArea(cat.id)}
                  className={`min-h-[38px] px-3.5 rounded-xl text-xs font-medium border transition-colors cursor-pointer disabled:opacity-50 ${
                    active
                      ? 'bg-emerald-600/15 border-emerald-500/50 text-emerald-800 dark:text-emerald-300 font-semibold'
                      : 'border-black/10 dark:border-white/10 hover:border-emerald-500/40 text-[#495D55] dark:text-[#9CB0A8]'
                  }`}
                >
                  {searchingNearby && activeCategory === cat.id ? `Finding ${cat.label}...` : `Find ${cat.label}`}
                </button>
              );
            })}
          </div>

          {statusMessage && (
            <div className="rounded-xl bg-amber-500/12 border border-amber-500/25 px-3.5 py-2 text-xs text-amber-900 dark:text-amber-200">
              {statusMessage}
            </div>
          )}

          {/* Explicit-height Map Canvas Container */}
          <div className="w-full h-[420px] sm:h-[500px] lg:h-[540px] rounded-2xl overflow-hidden border border-black/10 dark:border-white/10 relative">
            <GoogleMap
              mapId="DEMO_MAP_ID"
              defaultCenter={DEFAULT_CENTER}
              defaultZoom={13}
              gestureHandling="greedy"
              streetViewControl={false}
              mapTypeControl={false}
              internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
              onCenterChanged={(ev) => {
                const c = ev.detail.center;
                if (c) setCenter(c);
              }}
            >
              {/* Start Origin Pin */}
              <AdvancedMarker position={userOrigin} title={hasUserLocation ? 'Your Location' : 'Route Start'}>
                <div className="w-4 h-4 rounded-full bg-emerald-400 border-2 border-[#04130D] shadow-md" />
              </AdvancedMarker>

              {/* Real Discovered Places Markers */}
              {discovered.map((place) => (
                <PlaceMarkerItem
                  key={place.id}
                  place={place}
                  isSelected={selectedPlaceId === place.id}
                  isSaved={Boolean(savedByPlaceId[place.id])}
                  onSelect={() => setSelectedPlaceId(place.id)}
                  onClose={() => setSelectedPlaceId(null)}
                  onPlotRoute={(p) => void computeRouteTo(p, travelMode)}
                  onToggleSave={(p) => void handleToggleSavePlace(p)}
                />
              ))}
            </GoogleMap>
          </div>
        </SurfaceCard>

        {/* Active Route Summary Card */}
        {(computingRoute || routeSummary) && (
          <SurfaceCard className="p-4 sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                  <Footprints className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs text-[#556961] dark:text-[#8FA39B]">
                    Active Outdoor Route (Google Routes API)
                  </div>
                  <h3 className="font-display font-semibold text-base truncate">
                    {computingRoute ? 'Computing route...' : `To ${routeSummary?.destinationName}`}
                  </h3>
                </div>
              </div>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleSwitchTravelMode('WALKING')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    travelMode === 'WALKING'
                      ? 'bg-emerald-600 text-white border-transparent'
                      : 'border-black/12 dark:border-white/12'
                  }`}
                >
                  Walk / Run
                </button>
                <button
                  type="button"
                  onClick={() => handleSwitchTravelMode('BICYCLING')}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium border cursor-pointer ${
                    travelMode === 'BICYCLING'
                      ? 'bg-emerald-600 text-white border-transparent'
                      : 'border-black/12 dark:border-white/12'
                  }`}
                >
                  Cycle
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearRoutePolylines();
                    setRouteSummary(null);
                    setRouteTarget(null);
                  }}
                  className="p-1.5 rounded-lg text-[#6B7F77] hover:text-red-500 cursor-pointer"
                  aria-label="Clear route"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {routeSummary && !computingRoute && (
              <div className="grid grid-cols-3 gap-3 mt-4 pt-4 border-t border-black/8 dark:border-white/8">
                <div>
                  <div className="text-xs text-[#556961] dark:text-[#8FA39B]">Distance</div>
                  <div className="font-mono text-lg font-semibold tabular-nums mt-0.5">
                    {routeDistanceKm.toFixed(2)} km
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#556961] dark:text-[#8FA39B]">Est. Time</div>
                  <div className="font-mono text-lg font-semibold tabular-nums mt-0.5">
                    {routeMinutes} min
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[#556961] dark:text-[#8FA39B]">Est. Burn*</div>
                  <div className="font-mono text-lg font-semibold tabular-nums text-emerald-700 dark:text-emerald-400 mt-0.5">
                    ~{estimatedKcal} kcal
                  </div>
                </div>
              </div>
            )}
            {routeSummary && (
              <p className="mt-2 text-[11px] text-[#6B7F77] dark:text-[#7E948B]">
                *Calorie burn is a rough distance-based estimate; actual expenditure varies by pace, terrain, and body weight.
              </p>
            )}
          </SurfaceCard>
        )}
      </div>

      {/* Right 4 cols: Discovered Results + Saved Firestore Spots */}
      <div className="lg:col-span-4 space-y-5">
        <SurfaceCard className="p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold">Nearby Results</h2>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                Tap any category above to search this area
              </p>
            </div>
            <Compass className="w-4 h-4 text-emerald-500 shrink-0" />
          </div>

          {discovered.length === 0 ? (
            <div className="rounded-xl border border-dashed border-black/12 dark:border-white/12 p-5 text-center space-y-2">
              <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                Choose <strong>Find Gyms</strong>, <strong>Find Parks</strong>, or{' '}
                <strong>Find Running Trails</strong> to query live Google Places around the map.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5 max-h-[300px] overflow-y-auto pr-1">
              {discovered.map((place) => {
                const saved = Boolean(savedByPlaceId[place.id]);
                const selected = selectedPlaceId === place.id;
                return (
                  <div
                    key={place.id}
                    className={`rounded-xl border p-3 transition-colors ${
                      selected
                        ? 'border-emerald-500/60 bg-emerald-500/8'
                        : 'border-black/8 dark:border-white/8 bg-black/[0.015] dark:bg-white/[0.02]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedPlaceId(place.id);
                        map?.panTo(place.location);
                        map?.setZoom(15);
                      }}
                      className="w-full text-left cursor-pointer"
                    >
                      <div className="font-medium text-sm leading-snug">{place.name}</div>
                      {place.address && (
                        <div className="text-xs text-[#556961] dark:text-[#8FA39B] mt-0.5 line-clamp-2">
                          {place.address}
                        </div>
                      )}
                    </button>

                    <div className="flex items-center justify-between gap-2 mt-2.5 pt-2 border-t border-black/6 dark:border-white/6">
                      <span className="text-xs font-mono text-emerald-700 dark:text-emerald-400">
                        {place.rating !== null ? `★ ${place.rating.toFixed(1)}` : 'Live place'}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void computeRouteTo(place, travelMode)}
                          className="px-2.5 py-1 rounded-lg bg-emerald-600/15 hover:bg-emerald-600/25 text-emerald-800 dark:text-emerald-300 text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Navigation className="w-3 h-3" />
                          <span>Route</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleToggleSavePlace(place)}
                          className="px-2 py-1 rounded-lg border border-black/10 dark:border-white/10 hover:border-emerald-500/40 text-xs inline-flex items-center gap-1 cursor-pointer"
                        >
                          {saved ? (
                            <BookmarkCheck className="w-3.5 h-3.5 text-emerald-500" />
                          ) : (
                            <Bookmark className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </SurfaceCard>

        {/* Firestore Saved Training Spots (ToS-compliant: stores only placeId + user label) */}
        <SurfaceCard className="p-5 space-y-3.5">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h2 className="font-display text-base font-semibold">Saved Training Spots</h2>
              <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
                Synced to your account · live details fetched on click
              </p>
            </div>
            <Bookmark className="w-4 h-4 text-emerald-500 shrink-0" />
          </div>

          {savedPlaces.length === 0 ? (
            <p className="text-xs text-[#556961] dark:text-[#8FA39B] leading-relaxed">
              Bookmark any discovered gym, park, or running trail to quickly focus and route to it later.
            </p>
          ) : (
            <div className="space-y-2 max-h-[240px] overflow-y-auto pr-1">
              {savedPlaces.map((spot) => (
                <div
                  key={spot.id}
                  className="flex items-center justify-between gap-2 rounded-xl border border-black/8 dark:border-white/8 px-3 py-2.5"
                >
                  <button
                    type="button"
                    onClick={() => void handleFocusSavedSpot(spot)}
                    className="flex-1 min-w-0 text-left cursor-pointer hover:text-emerald-600 dark:hover:text-emerald-400"
                  >
                    <div className="text-sm font-medium truncate">{spot.customLabel}</div>
                    <div className="text-[11px] uppercase tracking-wider text-[#6B7F77]">
                      {spot.category}
                    </div>
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteOutdoorSpot(spot.id)}
                    aria-label={`Remove ${spot.customLabel}`}
                    className="p-1.5 rounded-lg text-[#6B7F77] hover:text-red-500 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </SurfaceCard>
      </div>
    </div>
  );
}

export function MapsExploreView() {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined)?.trim() ?? '';
  const [quotaBanner, setQuotaBanner] = useState<string | null>(() =>
    typeof window !== 'undefined' && window.__fittrackMapsQuotaExceeded
      ? 'This preview uses a shared Google Maps demo key with a daily quota limit. Attach your own Google Cloud project with billing enabled for uninterrupted Maps, Places, and Routes usage.'
      : null
  );

  useEffect(() => {
    const handler = () => {
      setQuotaBanner(
        'Google Maps daily demo quota or key restriction reached. Attach your own Google Cloud project with billing enabled to restore full Maps, Places, and Routes requests.'
      );
    };
    window.addEventListener('fittrack:maps-quota', handler);
    return () => window.removeEventListener('fittrack:maps-quota', handler);
  }, []);

  const handleQuotaExceeded = useCallback(() => {
    setQuotaBanner(
      'Google Maps daily demo quota reached for this preview key. Attach your own Google Cloud project with billing enabled for higher limits.'
    );
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <p className="text-xs text-[#556961] dark:text-[#8FA39B]">
            Google Maps Platform · Places API (New) &amp; Routes API
          </p>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight mt-1">
            Outdoor Routes &amp; Gym Finder
          </h1>
        </div>
      </div>

      {quotaBanner && (
        <div
          role="alert"
          className="rounded-2xl border border-amber-500/35 bg-amber-500/12 px-4 py-3.5 flex items-start justify-between gap-3 text-xs text-amber-950 dark:text-amber-100"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <div className="font-semibold">Google Maps Demo Quota Notice</div>
              <p className="leading-relaxed opacity-90">{quotaBanner}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setQuotaBanner(null)}
            aria-label="Dismiss quota notice"
            className="p-1 rounded-lg hover:bg-black/10 dark:hover:bg-white/10 cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {!apiKey ? (
        <SurfaceCard className="p-6 text-center space-y-2">
          <MapPin className="w-7 h-7 text-emerald-500 mx-auto" />
          <h2 className="font-display text-lg font-semibold">Google Maps Key Not Configured</h2>
          <p className="text-sm text-[#556961] dark:text-[#8FA39B] max-w-md mx-auto">
            Add <code className="font-mono text-xs">VITE_GOOGLE_MAPS_API_KEY</code> to your environment configuration to enable live maps, gym discovery, and running route planning.
          </p>
        </SurfaceCard>
      ) : (
        <APIProvider
          apiKey={apiKey}
          libraries={['places', 'routes', 'marker']}
          language="en"
          region="US"
        >
          <OutdoorMapWorkspace onQuotaExceeded={handleQuotaExceeded} />
        </APIProvider>
      )}
    </div>
  );
}
