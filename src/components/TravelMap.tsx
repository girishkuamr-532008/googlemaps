import React, { useEffect, useRef, useState } from 'react';
import {
  APILoadingStatus,
  AdvancedMarker,
  InfoWindow,
  Map as GoogleMap,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  Bike,
  Car,
  ExternalLink,
  Footprints,
  Heart,
  Navigation,
  TrainFront,
} from 'lucide-react';
import type {
  FavoritePlaceRecord,
  StopLocation,
  TravelMode,
  TripItinerary,
} from '../types/travel.ts';

interface RouteMetrics {
  distanceMeters: number;
  durationMillis: number;
}

interface TravelMapProps {
  itinerary: TripItinerary | null;
  selectedDay: number | null;
  onSelectDay: (day: number | null) => void;
  selectedStopId: string | null;
  onSelectStop: (stop: StopLocation | null) => void;
  travelMode: TravelMode;
  onTravelModeChange: (mode: TravelMode) => void;
  favoriteKeys: Set<string>;
  onToggleFavoriteStop: (stop: StopLocation) => void;
  focusFavorite?: FavoritePlaceRecord | null;
  isDark: boolean;
}

type ComputeRoutesPromise = ReturnType<
  typeof google.maps.routes.Route.computeRoutes
>;

function dispatchIfQuotaError(err: unknown) {
  const text = err instanceof Error ? err.message : String(err);
  if (
    text.includes('RESOURCE_EXHAUSTED') ||
    text.includes('OVER_QUERY_LIMIT') ||
    text.includes('429') ||
    text.includes('Quota')
  ) {
    window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
  }
}

function serializeCoord(lat: number, lng: number): string {
  return `${lat.toFixed(5)},${lng.toFixed(5)}`;
}

interface RouteOverlayProps {
  origin: { lat: number; lng: number } | null;
  destination: { lat: number; lng: number } | null;
  intermediates: Array<{ lat: number; lng: number }>;
  travelMode: TravelMode;
  onMetrics: (metrics: RouteMetrics | null) => void;
  onError: (message: string | null) => void;
}

function RouteOverlay({
  origin,
  destination,
  intermediates,
  travelMode,
  onMetrics,
  onError,
}: RouteOverlayProps) {
  const map = useMap();
  const routesLib = useMapsLibrary('routes');

  const polylinesRef = useRef<google.maps.Polyline[]>([]);
  const lastFetchedKeyRef = useRef<string | null>(null);
  const inFlightRef = useRef<{
    key: string;
    promise: ComputeRoutesPromise;
  } | null>(null);
  const onMetricsRef = useRef(onMetrics);
  const onErrorRef = useRef(onError);
  const intermediatesRef = useRef(intermediates);

  useEffect(() => {
    onMetricsRef.current = onMetrics;
    onErrorRef.current = onError;
    intermediatesRef.current = intermediates;
  });

  const originKey =
    origin && Number.isFinite(origin.lat) && Number.isFinite(origin.lng)
      ? serializeCoord(origin.lat, origin.lng)
      : '';
  const destinationKey =
    destination && Number.isFinite(destination.lat) && Number.isFinite(destination.lng)
      ? serializeCoord(destination.lat, destination.lng)
      : '';
  const intermediatesKey = intermediates
    .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng))
    .slice(0, 8)
    .map((pt) => serializeCoord(pt.lat, pt.lng))
    .join('|');

  useEffect(() => {
    if (!originKey || !destinationKey || originKey === destinationKey) {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;
      onMetricsRef.current(null);
      onErrorRef.current(null);
      return;
    }

    if (!routesLib || !map) {
      return;
    }

    const requestKey = `${originKey}->${intermediatesKey}->${destinationKey}:${travelMode}`;
    if (lastFetchedKeyRef.current === requestKey) {
      polylinesRef.current.forEach((p) => {
        if (p.getMap() !== map) p.setMap(map);
      });
      return;
    }

    let cancelled = false;
    const reuse = inFlightRef.current?.key === requestKey;
    let activePromise: ComputeRoutesPromise;

    if (reuse && inFlightRef.current) {
      activePromise = inFlightRef.current.promise;
    } else {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
      lastFetchedKeyRef.current = null;

      const [oLat, oLng] = originKey.split(',').map(Number);
      const [dLat, dLng] = destinationKey.split(',').map(Number);
      const safeIntermediates = intermediatesRef.current
        .filter((pt) => Number.isFinite(pt.lat) && Number.isFinite(pt.lng))
        .slice(0, 8)
        .filter((pt) => {
          const k = serializeCoord(pt.lat, pt.lng);
          return k !== originKey && k !== destinationKey;
        });

      const request: google.maps.routes.ComputeRoutesRequest = {
        origin: { lat: oLat, lng: oLng },
        destination: { lat: dLat, lng: dLng },
        ...(safeIntermediates.length > 0 && travelMode !== 'TRANSIT'
          ? {
              intermediates: safeIntermediates.map((pt) => ({
                location: { lat: pt.lat, lng: pt.lng },
              })),
            }
          : {}),
        travelMode,
        fields: ['path', 'distanceMeters', 'durationMillis', 'viewport'],
      };

      activePromise = routesLib.Route.computeRoutes(request);
      inFlightRef.current = { key: requestKey, promise: activePromise };
    }

    onErrorRef.current(null);

    activePromise
      .then(({ routes }) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;

        if (!routes || routes.length === 0) {
          onMetricsRef.current(null);
          onErrorRef.current('No direct route available for this travel mode.');
          return;
        }

        const primaryRoute = routes[0];
        const newPolylines = primaryRoute.createPolylines();
        newPolylines.forEach((polyline: google.maps.Polyline) => {
          polyline.setOptions({
            strokeColor: '#2563EB',
            strokeOpacity: 0.92,
            strokeWeight: 5,
          });
          polyline.setMap(map);
        });
        polylinesRef.current = newPolylines;

        if (primaryRoute.viewport) {
          map.fitBounds(primaryRoute.viewport, { top: 72, right: 44, bottom: 84, left: 44 });
        }

        onMetricsRef.current({
          distanceMeters: primaryRoute.distanceMeters ?? 0,
          durationMillis: primaryRoute.durationMillis ?? 0,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        if (inFlightRef.current?.key === requestKey) {
          inFlightRef.current = null;
        }
        lastFetchedKeyRef.current = requestKey;
        dispatchIfQuotaError(err);
        onMetricsRef.current(null);
        onErrorRef.current('Unable to compute live route right now.');
        console.error('Route computation error:', err);
      });

    return () => {
      cancelled = true;
    };
  }, [routesLib, map, originKey, destinationKey, intermediatesKey, travelMode]);

  useEffect(() => {
    return () => {
      polylinesRef.current.forEach((p) => p.setMap(null));
      polylinesRef.current = [];
    };
  }, []);

  return null;
}

function CameraController({
  target,
  zoom,
  boundsPoints,
}: {
  target: { lat: number; lng: number } | null;
  zoom?: number;
  boundsPoints: Array<{ lat: number; lng: number }>;
}) {
  const map = useMap();
  const coreLib = useMapsLibrary('core');

  useEffect(() => {
    if (!map || !target) return;
    map.panTo(target);
    if (zoom) {
      map.setZoom(zoom);
    }
  }, [map, target?.lat, target?.lng, zoom]);

  const pointsKey = boundsPoints.map((p) => serializeCoord(p.lat, p.lng)).join('|');
  useEffect(() => {
    if (!map || !coreLib || boundsPoints.length === 0 || target) return;
    const bounds = new coreLib.LatLngBounds();
    boundsPoints.forEach((pt) => {
      if (Number.isFinite(pt.lat) && Number.isFinite(pt.lng)) {
        bounds.extend(pt);
      }
    });
    if (!bounds.isEmpty()) {
      map.fitBounds(bounds, { top: 72, right: 44, bottom: 84, left: 44 });
    }
  }, [map, coreLib, pointsKey, target]);

  return null;
}

function formatDuration(ms: number): string {
  const totalMinutes = Math.round(ms / 60000);
  if (totalMinutes < 60) return `${totalMinutes} min`;
  const hrs = Math.floor(totalMinutes / 60);
  const mins = totalMinutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

function formatDistance(meters: number): string {
  const km = meters / 1000;
  return km >= 100 ? `${Math.round(km)} km` : `${km.toFixed(1)} km`;
}

const MODE_OPTIONS: Array<{
  id: TravelMode;
  label: string;
  Icon: React.ComponentType<{ className?: string }>;
}> = [
  { id: 'DRIVING', label: 'Drive', Icon: Car },
  { id: 'TRANSIT', label: 'Transit', Icon: TrainFront },
  { id: 'WALKING', label: 'Walk', Icon: Footprints },
  { id: 'BICYCLING', label: 'Bike', Icon: Bike },
];

function markerAccentColor(category: StopLocation['category'], isSelected: boolean): string {
  if (isSelected) return '#F59E0B';
  if (category === 'restaurant') return '#14B8A6';
  if (category === 'hotel') return '#0F172A';
  if (category === 'nature' || category === 'viewpoint') return '#0D9488';
  return '#2563EB';
}

export function TravelMap({
  itinerary,
  selectedDay,
  onSelectDay,
  selectedStopId,
  onSelectStop,
  travelMode,
  onTravelModeChange,
  favoriteKeys,
  onToggleFavoriteStop,
  focusFavorite,
  isDark,
}: TravelMapProps) {
  const apiStatus = useApiLoadingStatus();
  const [metrics, setMetrics] = useState<RouteMetrics | null>(null);
  const [routeError, setRouteError] = useState<string | null>(null);

  const visibleStops: Array<StopLocation & { dayNumber: number; orderIndex: number }> = [];
  if (itinerary) {
    const filteredDays =
      selectedDay === null
        ? itinerary.days
        : itinerary.days.filter((d) => d.dayNumber === selectedDay);
    let idx = 1;
    for (const day of filteredDays) {
      for (const stop of day.stops) {
        if (Number.isFinite(stop.lat) && Number.isFinite(stop.lng)) {
          visibleStops.push({ ...stop, dayNumber: day.dayNumber, orderIndex: idx++ });
        }
      }
    }
  }

  const routeOrigin =
    visibleStops.length >= 2
      ? { lat: visibleStops[0].lat, lng: visibleStops[0].lng }
      : itinerary && Number.isFinite(itinerary.originLat) && Number.isFinite(itinerary.originLng)
        ? { lat: itinerary.originLat, lng: itinerary.originLng }
        : null;

  const routeDestination =
    visibleStops.length >= 2
      ? {
          lat: visibleStops[visibleStops.length - 1].lat,
          lng: visibleStops[visibleStops.length - 1].lng,
        }
      : itinerary &&
          Number.isFinite(itinerary.destinationLat) &&
          Number.isFinite(itinerary.destinationLng)
        ? { lat: itinerary.destinationLat, lng: itinerary.destinationLng }
        : null;

  const routeIntermediates =
    visibleStops.length > 2
      ? visibleStops.slice(1, -1).map((s) => ({ lat: s.lat, lng: s.lng }))
      : [];

  const activeStop =
    selectedStopId ? visibleStops.find((s) => s.id === selectedStopId) ?? null : null;

  const cameraTarget = focusFavorite
    ? { lat: focusFavorite.lat, lng: focusFavorite.lng }
    : activeStop
      ? { lat: activeStop.lat, lng: activeStop.lng }
      : null;

  const boundsPoints = visibleStops.map((s) => ({ lat: s.lat, lng: s.lng }));

  return (
    <div className="relative w-full h-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
      <div className="absolute inset-0">
        <GoogleMap
          className="w-full h-full"
          style={{ width: '100%', height: '100%' }}
          defaultCenter={{ lat: 37.3861, lng: -122.0839 }}
          defaultZoom={7}
          mapId="DEMO_MAP_ID"
          gestureHandling="greedy"
          disableDefaultUI={false}
          fullscreenControl={false}
          streetViewControl={false}
          mapTypeControl={false}
          colorScheme={isDark ? 'DARK' : 'LIGHT'}
          internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
        >
        <RouteOverlay
          origin={routeOrigin}
          destination={routeDestination}
          intermediates={routeIntermediates}
          travelMode={travelMode}
          onMetrics={setMetrics}
          onError={setRouteError}
        />

        <CameraController
          target={cameraTarget}
          zoom={cameraTarget ? 12 : undefined}
          boundsPoints={boundsPoints}
        />

        {visibleStops.map((stop) => {
          const isSelected = stop.id === selectedStopId;
          const bg = markerAccentColor(stop.category, isSelected);
          return (
            <AdvancedMarker
              key={`${stop.dayNumber}-${stop.id}`}
              position={{ lat: stop.lat, lng: stop.lng }}
              zIndex={isSelected ? 50 : stop.orderIndex}
              onClick={() => onSelectStop(stop)}
              title={`${stop.orderIndex}. ${stop.name}`}
            >
              <button
                type="button"
                className="flex items-center justify-center rounded-full text-white font-mono text-xs font-semibold shadow-md ring-2 ring-white transition-transform hover:scale-110 cursor-pointer"
                style={{
                  width: isSelected ? 34 : 28,
                  height: isSelected ? 34 : 28,
                  backgroundColor: bg,
                }}
              >
                {stop.orderIndex}
              </button>
            </AdvancedMarker>
          );
        })}

        {focusFavorite && !itinerary && (
          <AdvancedMarker
            position={{ lat: focusFavorite.lat, lng: focusFavorite.lng }}
            title={focusFavorite.name}
          >
            <div className="flex items-center justify-center w-8 h-8 rounded-full bg-[#F59E0B] text-white shadow-md ring-2 ring-white">
              <Heart className="w-4 h-4 fill-current" />
            </div>
          </AdvancedMarker>
        )}

        {activeStop && (
          <InfoWindow
            position={{ lat: activeStop.lat, lng: activeStop.lng }}
            pixelOffset={[0, -34]}
            onCloseClick={() => onSelectStop(null)}
          >
            <div className="max-w-[240px] p-1 text-slate-900">
              <div className="font-display font-semibold text-sm leading-snug">
                {activeStop.name}
              </div>
              <div className="mt-1 text-xs text-slate-500 font-mono tabular-nums">
                Day {activeStop.dayNumber} · {activeStop.startTime} · $
                {activeStop.estimatedCostUsd}
              </div>
              <p className="mt-1.5 text-xs text-slate-700 leading-relaxed line-clamp-3">
                {activeStop.description}
              </p>
              <div className="mt-2.5 pt-2 border-t border-slate-200 flex items-center justify-between gap-2">
                <a
                  href={
                    activeStop.googleMapsUri ||
                    `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(
                      `${activeStop.name} ${activeStop.address}`
                    )}`
                  }
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1 text-xs font-medium text-[#2563EB] hover:underline"
                >
                  Open in Maps
                  <ExternalLink className="w-3 h-3" />
                </a>
                <button
                  type="button"
                  onClick={() => onToggleFavoriteStop(activeStop)}
                  className="inline-flex items-center gap-1 text-xs font-medium text-slate-700 hover:text-[#F59E0B] cursor-pointer"
                >
                  <Heart
                    className={`w-3.5 h-3.5 ${
                      favoriteKeys.has(`${activeStop.name}|${activeStop.lat.toFixed(3)}`)
                        ? 'fill-[#F59E0B] text-[#F59E0B]'
                        : ''
                    }`}
                  />
                  Save
                </button>
              </div>
            </div>
          </InfoWindow>
        )}
        </GoogleMap>
      </div>

      {apiStatus === APILoadingStatus.FAILED && (
        <div className="absolute inset-0 flex items-center justify-center bg-slate-100/95 dark:bg-slate-900/95 p-6 text-center z-20">
          <div className="max-w-sm space-y-2">
            <h3 className="text-sm font-display font-semibold text-slate-900 dark:text-white">
              Unable to load Google Maps
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
              Please check that your network allows access to Google Maps and that your API key is
              configured and within quota.
            </p>
          </div>
        </div>
      )}

      {/* Top floating map controls: Day filter + Travel mode */}
      <div className="absolute top-3 left-3 right-3 flex flex-wrap items-center justify-between gap-2 pointer-events-none">
        {itinerary ? (
          <div className="pointer-events-auto flex items-center gap-1 p-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm overflow-x-auto max-w-full">
            <button
              type="button"
              onClick={() => onSelectDay(null)}
              className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                selectedDay === null
                  ? 'bg-[#2563EB] text-white'
                  : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              All Days
            </button>
            {itinerary.days.map((day) => (
              <button
                key={day.dayNumber}
                type="button"
                onClick={() => {
                  onSelectDay(day.dayNumber);
                  onSelectStop(null);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  selectedDay === day.dayNumber
                    ? 'bg-[#2563EB] text-white'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                Day {day.dayNumber}
              </button>
            ))}
          </div>
        ) : (
          <div />
        )}

        <div className="pointer-events-auto flex items-center gap-1 p-1 bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-lg shadow-sm">
          {MODE_OPTIONS.map(({ id, label, Icon }) => {
            const active = travelMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onTravelModeChange(id)}
                title={label}
                className={`inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded-md whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                    : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bottom route summary strip */}
      {(itinerary || routeError) && (
        <div className="absolute bottom-4 left-4 right-4 flex items-end justify-between pointer-events-none">
          <div className="pointer-events-auto bg-white/95 dark:bg-slate-900/95 backdrop-blur-sm border border-slate-200 dark:border-slate-700 rounded-xl shadow-sm px-4 py-2.5 flex items-center gap-4 text-xs">
            <Navigation className="w-4 h-4 text-[#2563EB] shrink-0" />
            {routeError ? (
              <span className="text-amber-700 dark:text-amber-400">{routeError}</span>
            ) : metrics ? (
              <div className="flex items-center gap-3 text-slate-700 dark:text-slate-200 font-mono tabular-nums">
                <span className="font-semibold text-slate-900 dark:text-white">
                  {formatDistance(metrics.distanceMeters)}
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span>{formatDuration(metrics.durationMillis)}</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {visibleStops.length} stops
                </span>
              </div>
            ) : itinerary ? (
              <div className="flex items-center gap-3 text-slate-700 dark:text-slate-200 font-mono tabular-nums">
                <span className="font-semibold text-slate-900 dark:text-white">
                  ~{Math.round(itinerary.distanceKm)} km
                </span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span>~{itinerary.driveDurationHours.toFixed(1)} hrs</span>
                <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                  ·
                </span>
                <span className="text-slate-500 dark:text-slate-400">
                  {visibleStops.length} stops
                </span>
              </div>
            ) : null}
          </div>
        </div>
      )}
    </div>
  );
}

interface PlaceSearchInputProps {
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  id: string;
}

export function PlaceSearchInput({
  value,
  onChange,
  placeholder,
  id,
}: PlaceSearchInputProps) {
  const placesLib = useMapsLibrary('places');
  const containerRef = useRef<HTMLDivElement>(null);
  const [useFallback, setUseFallback] = useState(false);

  useEffect(() => {
    if (!placesLib || !containerRef.current) return;

    let autocompleteEl: google.maps.places.PlaceAutocompleteElement | null = null;
    try {
      autocompleteEl = new placesLib.PlaceAutocompleteElement();
      autocompleteEl.setAttribute('placeholder', placeholder);
      containerRef.current.innerHTML = '';
      containerRef.current.appendChild(autocompleteEl);

      const listener = (e: Event) => {
        const event = e as google.maps.places.PlacePredictionSelectEvent;
        const place = event.placePrediction?.toPlace();
        if (!place) return;
        void place
          .fetchFields({ fields: ['displayName', 'formattedAddress'] })
          .then(() => {
            const label = place.formattedAddress || place.displayName || '';
            if (label) onChange(label);
          })
          .catch((err: unknown) => {
            dispatchIfQuotaError(err);
          });
      };

      autocompleteEl.addEventListener('gmp-select', listener);

      return () => {
        autocompleteEl?.removeEventListener('gmp-select', listener);
        if (containerRef.current) {
          containerRef.current.innerHTML = '';
        }
      };
    } catch {
      setUseFallback(true);
    }
  }, [placesLib, placeholder]);

  if (useFallback || !placesLib) {
    return (
      <input
        id={id}
        type="text"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full h-10 px-3 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-[#2563EB]"
      />
    );
  }

  return (
    <div className="space-y-1">
      <div
        ref={containerRef}
        className="rounded-lg overflow-hidden border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800"
      />
      {value && (
        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
          Selected: {value}
        </p>
      )}
    </div>
  );
}
