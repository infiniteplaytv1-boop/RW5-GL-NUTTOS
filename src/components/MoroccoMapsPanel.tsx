/// <reference types="google.maps" />
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdvancedMarker,
  APIProvider,
  InfoWindow,
  Map as GoogleMap,
  Pin,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import {
  CloudSun,
  Compass,
  Navigation,
  Plus,
  Route as RouteIcon,
  Trash2,
} from 'lucide-react';
import {
  ActiveMoroccoItinerary,
  DetailedWeatherData,
  GpsPoint,
  MOROCCO_CITIES,
  MoroccoLocation,
  WatchOsState,
} from '../lib/rw5Types';

interface MoroccoMapsPanelProps {
  watchState: WatchOsState;
  setWatchState: React.Dispatch<React.SetStateAction<WatchOsState>>;
  onSyncCityWeather: (city: MoroccoLocation) => Promise<DetailedWeatherData | null>;
}

const MOROCCO_CENTER = { lat: 31.7917, lng: -7.0926 };

interface PolylineOverlayProps {
  encodedPolyline: string;
  workoutTrack: GpsPoint[];
}

const MoroccoPolylineOverlay: React.FC<PolylineOverlayProps> = ({
  encodedPolyline,
  workoutTrack,
}) => {
  const map = useMap();
  const geometryLib = useMapsLibrary('geometry');
  const mapsLib = useMapsLibrary('maps');
  const coreLib = useMapsLibrary('core');
  const routePolylineRef = useRef<google.maps.Polyline | null>(null);
  const workoutPolylineRef = useRef<google.maps.Polyline | null>(null);

  useEffect(() => {
    if (!map || !geometryLib || !mapsLib || !coreLib) return;

    if (routePolylineRef.current) {
      routePolylineRef.current.setMap(null);
      routePolylineRef.current = null;
    }

    if (encodedPolyline) {
      try {
        const path = geometryLib.encoding.decodePath(encodedPolyline);
        const poly = new mapsLib.Polyline({
          path,
          geodesic: true,
          strokeColor: '#06B6D4',
          strokeOpacity: 0.92,
          strokeWeight: 5,
        });
        poly.setMap(map);
        routePolylineRef.current = poly;

        const bounds = new coreLib.LatLngBounds();
        path.forEach((pt: google.maps.LatLng) => bounds.extend(pt));
        if (!bounds.isEmpty()) {
          map.fitBounds(bounds, 48);
        }
      } catch {
        // Ignore malformed polyline string
      }
    }

    return () => {
      if (routePolylineRef.current) {
        routePolylineRef.current.setMap(null);
        routePolylineRef.current = null;
      }
    };
  }, [map, geometryLib, mapsLib, coreLib, encodedPolyline]);

  useEffect(() => {
    if (!map || !mapsLib) return;
    if (workoutPolylineRef.current) {
      workoutPolylineRef.current.setMap(null);
      workoutPolylineRef.current = null;
    }

    if (workoutTrack.length > 1) {
      const poly = new mapsLib.Polyline({
        path: workoutTrack.map((p) => ({ lat: p.lat, lng: p.lng })),
        geodesic: true,
        strokeColor: '#10B981',
        strokeOpacity: 0.95,
        strokeWeight: 4,
      });
      poly.setMap(map);
      workoutPolylineRef.current = poly;
    }

    return () => {
      if (workoutPolylineRef.current) {
        workoutPolylineRef.current.setMap(null);
        workoutPolylineRef.current = null;
      }
    };
  }, [map, mapsLib, workoutTrack]);

  return null;
};

function formatDurationSec(durationStr?: string): string {
  if (!durationStr) return '--';
  const sec = Number(durationStr.replace('s', ''));
  if (!Number.isFinite(sec)) return durationStr;
  const hrs = Math.floor(sec / 3600);
  const mins = Math.round((sec % 3600) / 60);
  return hrs > 0 ? `${hrs}h ${mins}m` : `${mins} min`;
}

export const MoroccoMapsPanel: React.FC<MoroccoMapsPanelProps> = ({
  watchState,
  setWatchState,
  onSyncCityWeather,
}) => {
  const apiKey = (import.meta.env.VITE_GOOGLE_MAPS_API_KEY as string | undefined) ?? '';
  const [selectedCity, setSelectedCity] = useState<MoroccoLocation | null>(null);
  const [stopIds, setStopIds] = useState<string[]>(['casablanca', 'rabat', 'marrakech']);
  const [addCityId, setAddCityId] = useState<string>('fes');
  const [travelMode, setTravelMode] = useState<'DRIVE' | 'WALK' | 'BICYCLE'>('DRIVE');
  const [optimizeOrder, setOptimizeOrder] = useState<boolean>(false);
  const [computing, setComputing] = useState<boolean>(false);
  const [routeError, setRouteError] = useState<string>('');
  const [weatherSyncMsg, setWeatherSyncMsg] = useState<string>('');

  const itineraryStops = useMemo(
    () =>
      stopIds
        .map((id) => MOROCCO_CITIES.find((c) => c.id === id))
        .filter((c): c is MoroccoLocation => Boolean(c)),
    [stopIds]
  );

  const computeMoroccoItinerary = useCallback(async () => {
    if (itineraryStops.length < 2) {
      setRouteError('Select at least 2 Morocco cities for an itinerary.');
      return;
    }
    setComputing(true);
    setRouteError('');

    const origin = itineraryStops[0];
    const destination = itineraryStops[itineraryStops.length - 1];
    const intermediates = itineraryStops.slice(1, -1);

    try {
      const resp = await fetch('/api/maps/route', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          origin: { lat: origin.lat, lng: origin.lng },
          destination: { lat: destination.lat, lng: destination.lng },
          intermediates: intermediates.map((p) => ({ lat: p.lat, lng: p.lng })),
          travelMode,
          optimizeWaypointOrder: optimizeOrder && intermediates.length > 1,
        }),
      });
      const data = await resp.json();
      if (!resp.ok || data.quotaExceeded) {
        if (resp.status === 429 || data.quotaExceeded) {
          window.dispatchEvent(
            new CustomEvent('gmp-quota-exceeded', { detail: { reason: 'Routes 429' } })
          );
        }
        setRouteError(data.error || `Routes API returned HTTP ${resp.status}`);
        return;
      }

      const route = data.routes?.[0];
      if (!route) {
        setRouteError('No route returned for the selected Morocco stops.');
        return;
      }

      let orderedStops = itineraryStops;
      if (
        Array.isArray(route.optimizedIntermediateWaypointIndex) &&
        route.optimizedIntermediateWaypointIndex.length === intermediates.length
      ) {
        const reorderedMids = route.optimizedIntermediateWaypointIndex.map(
          (idx: number) => intermediates[idx] ?? intermediates[0]
        );
        orderedStops = [origin, ...reorderedMids, destination];
        setStopIds(orderedStops.map((s) => s.id));
      }

      const steps: ActiveMoroccoItinerary['steps'] = [];
      for (const leg of route.legs ?? []) {
        for (const step of leg.steps ?? []) {
          if (step.navigationInstruction?.instructions) {
            steps.push({
              instruction: step.navigationInstruction.instructions,
              distanceMeters: step.distanceMeters ?? 0,
              durationText: formatDurationSec(step.staticDuration),
            });
          }
        }
      }

      const nextItinerary: ActiveMoroccoItinerary = {
        title: orderedStops.map((s) => s.name).join(' -> '),
        travelMode,
        stops: orderedStops,
        distanceMeters: route.distanceMeters ?? 0,
        durationText: formatDurationSec(route.duration),
        encodedPolyline: route.polyline?.encodedPolyline ?? '',
        steps,
        source: 'google_routes_api',
      };

      setWatchState((prev) => ({
        ...prev,
        activeItinerary: nextItinerary,
        lastSyncTime: new Date().toLocaleTimeString(),
      }));
    } catch (err) {
      setRouteError(err instanceof Error ? err.message : 'Failed to reach Routes API proxy.');
    } finally {
      setComputing(false);
    }
  }, [itineraryStops, travelMode, optimizeOrder, setWatchState]);

  const applyPreset = (preset: 'grand_tour' | 'imperial' | 'sahara' | 'atlas_coast') => {
    if (preset === 'grand_tour') {
      setStopIds(['tangier', 'chefchaouen', 'fes', 'marrakech', 'casablanca']);
      setTravelMode('DRIVE');
    } else if (preset === 'imperial') {
      setStopIds(['rabat', 'fes', 'marrakech']);
      setTravelMode('DRIVE');
    } else if (preset === 'sahara') {
      setStopIds(['marrakech', 'ouarzazate', 'merzouga']);
      setTravelMode('DRIVE');
    } else {
      setStopIds(['tangier', 'rabat', 'casablanca', 'essaouira', 'agadir', 'dakhla']);
      setTravelMode('DRIVE');
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
      {/* Left Itinerary & Watch Sync Controls */}
      <section className="lg:col-span-5 bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 flex flex-col gap-4">
        <div className="flex items-center justify-between border-b border-slate-200 dark:border-slate-800 pb-3">
          <div>
            <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white flex items-center gap-2">
              <Compass className="w-4 h-4 text-cyan-500" />
              Morocco Maps & Itinerary Planner
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Full Morocco coverage · Google Routes API · Synced to Watch
            </p>
          </div>
        </div>

        {/* Presets */}
        <div>
          <div className="text-xs font-medium text-slate-700 dark:text-slate-300 mb-2">
            Morocco Route Presets
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => applyPreset('grand_tour')}
              className="px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-left hover:border-cyan-500"
            >
              North & Imperial Tour
            </button>
            <button
              type="button"
              onClick={() => applyPreset('sahara')}
              className="px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-left hover:border-cyan-500"
            >
              Marrakech to Sahara
            </button>
            <button
              type="button"
              onClick={() => applyPreset('imperial')}
              className="px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-left hover:border-cyan-500"
            >
              Imperial Cities Loop
            </button>
            <button
              type="button"
              onClick={() => applyPreset('atlas_coast')}
              className="px-2.5 py-2 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-left hover:border-cyan-500"
            >
              Tangier to Dakhla Coast
            </button>
          </div>
        </div>

        {/* Ordered Stops Builder */}
        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-slate-700 dark:text-slate-300">
              Itinerary Stops ({itineraryStops.length})
            </span>
            <select
              aria-label="Route travel mode"
              value={travelMode}
              onChange={(e) => setTravelMode(e.target.value as 'DRIVE' | 'WALK' | 'BICYCLE')}
              className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-mono"
            >
              <option value="DRIVE">DRIVE</option>
              <option value="WALK">WALK</option>
              <option value="BICYCLE">BICYCLE</option>
            </select>
          </div>

          <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
            {itineraryStops.map((stop, idx) => (
              <div
                key={`${stop.id}-${idx}`}
                className="flex items-center justify-between px-2.5 py-1.5 rounded-lg bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 text-xs"
              >
                <div className="flex items-center gap-2">
                  <span className="w-5 h-5 rounded-full bg-cyan-600 text-white text-[10px] font-mono flex items-center justify-center">
                    {idx + 1}
                  </span>
                  <span className="font-medium text-slate-900 dark:text-white">{stop.name}</span>
                  <span className="text-[11px] text-slate-500">{stop.region}</span>
                </div>
                {itineraryStops.length > 2 && (
                  <button
                    type="button"
                    aria-label={`Remove ${stop.name}`}
                    onClick={() =>
                      setStopIds((prev) => prev.filter((_, i) => i !== idx))
                    }
                    className="text-slate-400 hover:text-rose-400 p-1"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          <div className="flex gap-2">
            <select
              aria-label="Add Morocco city stop"
              value={addCityId}
              onChange={(e) => setAddCityId(e.target.value)}
              className="flex-1 px-2.5 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs"
            >
              {MOROCCO_CITIES.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name} ({c.region})
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => setStopIds((prev) => [...prev, addCityId])}
              className="px-3 py-1.5 rounded-lg bg-slate-800 text-white text-xs font-medium flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" /> Add Stop
            </button>
          </div>

          <label className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400">
            <input
              type="checkbox"
              checked={optimizeOrder}
              onChange={(e) => setOptimizeOrder(e.target.checked)}
              className="accent-cyan-500"
            />
            Optimize intermediate waypoint order
          </label>
        </div>

        <button
          type="button"
          onClick={computeMoroccoItinerary}
          disabled={computing}
          className="w-full py-2.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2"
        >
          <RouteIcon className="w-4 h-4" />
          {computing ? 'Computing via Google Routes API…' : 'Compute Morocco Route & Sync to Watch'}
        </button>

        {routeError && (
          <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-700 dark:text-amber-300">
            {routeError}
          </div>
        )}

        {/* Active Route & Turn-by-Turn Summary */}
        {watchState.activeItinerary && (
          <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 space-y-2 flex-1 overflow-y-auto max-h-56">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-900 dark:text-white">
                {watchState.activeItinerary.title}
              </span>
              <span className="text-xs font-mono text-cyan-600 dark:text-cyan-300 tabular-nums">
                {(watchState.activeItinerary.distanceMeters / 1000).toFixed(1)} km ·{' '}
                {watchState.activeItinerary.durationText}
              </span>
            </div>
            <div className="space-y-1">
              {watchState.activeItinerary.steps.slice(0, 8).map((st, idx) => (
                <div
                  key={idx}
                  className="text-[11px] text-slate-600 dark:text-slate-300 flex justify-between gap-2 border-t border-slate-200/60 dark:border-slate-800/80 pt-1"
                >
                  <span className="truncate">
                    {idx + 1}. {st.instruction}
                  </span>
                  <span className="font-mono text-slate-400 shrink-0 tabular-nums">
                    {(st.distanceMeters / 1000).toFixed(1)} km
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Right Interactive Google Map of All Morocco + Live Watch GPS Overlay */}
      <section className="lg:col-span-7 bg-white dark:bg-[#0F1522] border border-slate-200 dark:border-slate-800 rounded-2xl p-4 flex flex-col gap-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              Google Maps — Full Morocco Coverage & Live Watch GPS Track
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400 font-mono tabular-nums">
              Watch GNSS: {watchState.workout.currentLat.toFixed(4)},{' '}
              {watchState.workout.currentLng.toFixed(4)} ·{' '}
              {watchState.workout.active ? `${watchState.workout.mode} ACTIVE` : 'GPS Standby'}
            </p>
          </div>
          <button
            type="button"
            onClick={async () => {
              const targetCity = selectedCity ?? MOROCCO_CITIES[5];
              setWeatherSyncMsg(`Syncing ${targetCity.name} weather…`);
              const w = await onSyncCityWeather(targetCity);
              setWeatherSyncMsg(
                w
                  ? `${w.cityName}: ${w.tempC}°C (${w.source === 'google_weather_api' ? 'Live Google Weather' : 'Reference'})`
                  : 'Weather sync failed'
              );
            }}
            className="px-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-medium flex items-center gap-1.5"
          >
            <CloudSun className="w-3.5 h-3.5 text-cyan-500" />
            Sync {(selectedCity ?? MOROCCO_CITIES[5]).name} Weather
          </button>
        </div>

        {weatherSyncMsg && (
          <div className="text-xs font-mono text-cyan-600 dark:text-cyan-300">
            {weatherSyncMsg}
          </div>
        )}

        <div className="w-full flex-1 min-h-[480px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 relative">
          {!apiKey ? (
            <div className="w-full h-full flex items-center justify-center bg-slate-900 text-slate-300 text-sm p-6 text-center">
              Google Maps API key is missing in VITE_GOOGLE_MAPS_API_KEY.
            </div>
          ) : (
            <APIProvider apiKey={apiKey} language="en" region="MA">
              <GoogleMap
                defaultCenter={MOROCCO_CENTER}
                defaultZoom={6}
                mapId="DEMO_MAP_ID"
                gestureHandling="greedy"
                internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
                style={{ width: '100%', height: '100%' }}
              >
                <MoroccoPolylineOverlay
                  encodedPolyline={watchState.activeItinerary?.encodedPolyline ?? ''}
                  workoutTrack={watchState.workout.track}
                />

                {MOROCCO_CITIES.map((city) => {
                  const stopIdx = itineraryStops.findIndex((s) => s.id === city.id);
                  const isStop = stopIdx >= 0;
                  return (
                    <AdvancedMarker
                      key={city.id}
                      position={{ lat: city.lat, lng: city.lng }}
                      onClick={() => setSelectedCity(city)}
                      title={city.name}
                    >
                      <Pin
                        background={isStop ? '#06B6D4' : '#334155'}
                        borderColor={isStop ? '#ECFEFF' : '#94A3B8'}
                        glyphColor="#FFFFFF"
                        glyph={isStop ? String(stopIdx + 1) : undefined}
                      />
                    </AdvancedMarker>
                  );
                })}

                {/* Live Watch Exercises GPS Marker */}
                <AdvancedMarker
                  position={{
                    lat: watchState.workout.currentLat,
                    lng: watchState.workout.currentLng,
                  }}
                  title="RW5 Watch Live GPS"
                >
                  <div className="px-2 py-1 rounded-full bg-emerald-500 text-slate-950 font-mono text-[10px] font-bold shadow-lg border-2 border-white flex items-center gap-1">
                    <Navigation className="w-3 h-3" /> RW5 GPS
                  </div>
                </AdvancedMarker>

                {selectedCity && (
                  <InfoWindow
                    position={{ lat: selectedCity.lat, lng: selectedCity.lng }}
                    onCloseClick={() => setSelectedCity(null)}
                  >
                    <div className="text-slate-900 text-xs p-1 space-y-1">
                      <div className="font-semibold">{selectedCity.name}</div>
                      <div className="text-slate-600">{selectedCity.region}</div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {selectedCity.lat.toFixed(4)}, {selectedCity.lng.toFixed(4)}
                      </div>
                    </div>
                  </InfoWindow>
                )}
              </GoogleMap>
            </APIProvider>
          )}
        </div>
      </section>
    </div>
  );
};
