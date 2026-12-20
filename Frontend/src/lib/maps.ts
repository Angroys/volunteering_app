import { trLanguage } from '../i18n/tr';

/* Only the parts of the Google Maps API this app calls. */
export interface LatLng { lat: number; lng: number }
interface MapEvent { latLng: { lat(): number; lng(): number } }
export interface GMap { setCenter(p: LatLng): void; getCenter(): { lat(): number; lng(): number } | undefined; setOptions(o: object): void; panTo(p: LatLng): void; getZoom(): number | undefined; setZoom(z: number): void; fitBounds(b: unknown, pad?: number): void; addListener(e: string, f: (e: MapEvent) => void): void }
export interface GMarker { setMap(m: GMap | null): void; addListener(e: string, f: (e: MapEvent) => void): void }
interface GeoResult { formatted_address: string; geometry: { location: { lat(): number; lng(): number } }; address_components: { long_name: string; types: string[] }[] }
export interface GoogleMaps {
  Map: new (el: HTMLElement, o: object) => GMap;
  Marker: new (o: object) => GMarker;
  LatLngBounds: new () => { extend(p: LatLng): void };
  Geocoder: new () => { geocode(q: object): Promise<{ results: GeoResult[] }> };
}

const KEY = import.meta.env.VITE_GOOGLE_MAPS_KEY as string | undefined;
export const CHISINAU: LatLng = { lat: 47.0245, lng: 28.8323 };
export const hasGoogleMaps = !!KEY;

// Google refused the key. It won't change its mind until the app is reloaded.
let refused = false;
export const refuseMaps = () => { refused = true; };
export const mapsRefused = () => refused;

const WAIT_MS = 10_000;
let loading: Promise<GoogleMaps> | null = null;
export const loadMaps = (): Promise<GoogleMaps> =>
  (loading ??= new Promise((resolve, reject) => {
    const w = window as unknown as Record<string, unknown>;
    // No second try: the script is on the page already, and may still answer.
    const timer = setTimeout(() => reject(new Error('maps')), WAIT_MS);
    w.relayMapsReady = () => {
      clearTimeout(timer);
      const { maps } = w.google as { maps: GoogleMaps };
      resolve(maps);
      loading = Promise.resolve(maps); // too late for this page, in time for the next
    };
    const script = document.createElement('script');
    script.src = `https://maps.googleapis.com/maps/api/js?key=${KEY}&loading=async&callback=relayMapsReady&region=MD&language=${trLanguage()}`;
    script.async = true;
    script.onerror = () => { clearTimeout(timer); loading = null; reject(new Error('maps')); };
    document.head.append(script);
  }));

export async function findAddress(address: string): Promise<LatLng | null> {
  try {
    const { results } = await new (await loadMaps()).Geocoder().geocode({ address: `${address}, Chișinău, Moldova` });
    const at = results[0]?.geometry.location;
    return at ? { lat: at.lat(), lng: at.lng() } : null;
  } catch {
    return null; // Google answers "nothing found" with an error
  }
}

export async function streetAt(location: LatLng): Promise<string> {
  try {
    const { results } = await new (await loadMaps()).Geocoder().geocode({ location });
    for (const r of results) {
      const part = (t: string) => r.address_components.find((c) => c.types.includes(t))?.long_name;
      if (part('route')) return [part('route'), part('street_number')].filter(Boolean).join(' ');
    }
  } catch { /* no address there */ }
  return '';
}

export const mapsLink = (query: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
