import React, { useEffect, useRef, useState } from 'react';
import { motion } from 'framer-motion';
import { Icon } from './Icon';
import { CHISINAU, hasGoogleMaps, loadMaps, mapsRefused, placeOf, refuseMaps, type GMap, type GMarker, type GoogleMaps, type LatLng } from '../../lib/maps';
import { useI18n } from '../../i18n/I18nContext';
import { tr } from '../../i18n/tr';

export interface MapPinData {
  id: string;
  label: string;
  icon: string;
  color: string;
  x: number; // percent
  y: number; // percent
  lat?: number | null;
  lng?: number | null;
  /** Looked up when the event has no position yet. */
  address?: string;
}

interface ChisinauMapProps {
  height?: number;
  pins?: MapPinData[];
  selectedPinId?: string;
  onSelectPin?: (id: string) => void;
  showCityPill?: boolean;
  showUserLocation?: boolean;
  editablePin?: { x: number; y: number };
  onMovePin?: (pos: { x: number; y: number }) => void;
  /** The same pin on the real map. */
  point?: LatLng | null;
  onMovePoint?: (pos: LatLng) => void;
  compact?: boolean;
}

const STYLES = [
  { featureType: 'poi.business', stylers: [{ visibility: 'off' }] },
  { featureType: 'transit', elementType: 'labels.icon', stylers: [{ visibility: 'off' }] },
];

const HEART = 'M12 21.3l-1.4-1.3C5.4 15.4 2 12.3 2 8.5 2 5.4 4.4 3 7.5 3c1.7 0 3.4.8 4.5 2.1C13.1 3.8 14.8 3 16.5 3 19.6 3 22 5.4 22 8.5c0 3.8-3.4 6.9-8.6 11.5L12 21.3z';
/** A drawn pin. White with a dashed edge when the place is only a guess. */
const drawing = (color: string, guess: boolean) => `data:image/svg+xml,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="44" height="54" viewBox="0 0 44 54"><ellipse cx="22" cy="50.5" rx="8" ry="2.5" fill="#102D24" opacity=".22"/><path d="M22 2C11.5 2 3 10.3 3 20.7 3 34 22 50 22 50s19-16 19-29.3C41 10.3 32.5 2 22 2z" fill="${guess ? '#fff' : color}" stroke="${guess ? color : '#fff'}" stroke-width="2.5"${guess ? ' stroke-dasharray="4 3"' : ''}/><path transform="translate(11 10) scale(.92)" d="${HEART}" fill="${guess ? color : '#fff'}"/></svg>`)}`;

// Where the person left each map, so opening an event and coming back keeps it.
const views = new Map<string, { center: LatLng; zoom: number }>();

const RealMap: React.FC<ChisinauMapProps & { onFail: () => void }> = ({
  height = 231, pins = [], onSelectPin, point, onMovePoint, onFail,
}) => {
  const box = useRef<HTMLDivElement>(null);
  const [gm, setGm] = useState<{ maps: GoogleMaps; map: GMap } | null>(null);
  const zoomed = useRef(false);
  const viewKey = useRef('');
  const calls = useRef({ onSelectPin, onMovePoint, onFail });
  calls.current = { onSelectPin, onMovePoint, onFail };

  useEffect(() => {
    let cancelled = false;
    const w = window as unknown as Record<string, unknown>;
    w.gm_authFailure = () => { refuseMaps(); calls.current.onFail(); }; // Google calls this when it refuses the key
    loadMaps().then((maps) => {
      if (cancelled || !box.current) return;
      const map = new maps.Map(box.current, {
        center: CHISINAU, zoom: 13, styles: STYLES, disableDefaultUI: true, zoomControl: true,
        gestureHandling: 'cooperative', clickableIcons: false,
      });
      map.addListener('click', (e) => calls.current.onMovePoint?.({ lat: e.latLng.lat(), lng: e.latLng.lng() }));
      map.addListener('idle', () => {
        map.setOptions({ maxZoom: null }); // the limit is for the first view only
        const at = map.getCenter();
        const zoom = map.getZoom();
        if (viewKey.current && at && zoom) views.set(viewKey.current, { center: { lat: at.lat(), lng: at.lng() }, zoom });
      });
      setGm({ maps, map });
    }).catch(() => { if (!cancelled) calls.current.onFail(); });
    return () => { cancelled = true; };
  }, []);

  // Events saved without a position: find their street, or show them by the centre as a guess.
  const [found, setFound] = useState<Record<string, LatLng | null>>({});
  const missing = point === undefined ? [...new Set(pins.filter((p) => p.lat == null || p.lng == null).map((p) => p.address ?? ''))] : [];
  const unknown = missing.filter((a) => !(a in found));
  useEffect(() => {
    if (!gm || !unknown.length) return;
    let cancelled = false;
    void Promise.all(unknown.map(async (a) => [a, a ? await placeOf(a) : null] as const))
      .then((all) => { if (!cancelled) setFound((f) => ({ ...f, ...Object.fromEntries(all) })); });
    return () => { cancelled = true; };
  }, [gm, unknown.join('|')]);

  let guesses = 0;
  const places = point !== undefined
    ? (point ? [{ id: '', label: '', color: '#00543B', guess: false, ...point }] : [])
    : pins.map((p) => {
      const at = p.lat != null && p.lng != null ? { lat: p.lat, lng: p.lng } : found[p.address ?? ''];
      if (at) return { id: p.id, label: p.label, color: p.color, guess: false, lat: at.lat, lng: at.lng };
      const turn = guesses++; // side by side, so none hides another
      return {
        id: p.id, label: p.label, color: p.color, guess: true,
        lat: CHISINAU.lat + 0.012 * Math.ceil(turn / 6) * Math.sin(turn), lng: CHISINAU.lng + 0.018 * Math.ceil(turn / 6) * Math.cos(turn),
      };
    });
  const ready = !!gm && unknown.length === 0;
  const key = JSON.stringify(places);

  useEffect(() => {
    if (!gm || !ready) return;
    const { maps, map } = gm;
    const markers: GMarker[] = places.map((p) => {
      const marker = new maps.Marker({
        map, position: { lat: p.lat, lng: p.lng }, title: p.label, draggable: !!calls.current.onMovePoint,
        icon: { url: drawing(p.color, p.guess), anchor: { x: 22, y: 50 }, labelOrigin: { x: 22, y: 64 } },
        label: p.label ? { text: p.guess ? tr('{0} · approximate', p.label) : p.label, className: 'map-label', color: '#102D24', fontSize: '12px', fontWeight: '700' } : undefined,
      });
      marker.addListener('click', () => calls.current.onSelectPin?.(p.id));
      marker.addListener('dragend', (e) => calls.current.onMovePoint?.({ lat: e.latLng.lat(), lng: e.latLng.lng() }));
      return marker;
    });
    if (point && places.length) {
      map.panTo(places[0]);
      if (!zoomed.current) map.setZoom(Math.max(15, map.getZoom() ?? 0)); // later moves keep their zoom
      zoomed.current = true;
    }
    if (point === undefined && places.length) {
      // Only the first view fits the pins; after that the map stays where the person moved it.
      viewKey.current = places.map((p) => `${p.id}:${p.lat},${p.lng}`).sort().join();
      const left = views.get(viewKey.current);
      if (!zoomed.current && left) {
        map.setCenter(left.center);
        map.setZoom(left.zoom);
      } else if (!zoomed.current) {
        const bounds = new maps.LatLngBounds();
        places.forEach((p) => bounds.extend(p));
        map.setOptions({ maxZoom: places.every((p) => p.guess) ? 13 : 15 });
        map.fitBounds(bounds, 48);
      }
      zoomed.current = true;
    }
    return () => markers.forEach((m) => m.setMap(null));
  }, [gm, ready, key]);

  return <div ref={box} data-testid="google-map" className="w-full overflow-hidden rounded-[24px] bg-[#F3F8F0]" style={{ height }} />;
};

/** Google Maps, or the drawn map when there is no key or Google doesn't answer. */
export const ChisinauMap: React.FC<ChisinauMapProps> = (props) => {
  const [failed, setFailed] = useState(mapsRefused);
  return hasGoogleMaps && !failed ? <RealMap {...props} onFail={() => setFailed(true)} /> : <DrawnMap {...props} />;
};

const DrawnMap: React.FC<ChisinauMapProps> = ({
  height = 231,
  pins = [],
  selectedPinId,
  onSelectPin,
  showCityPill = true,
  showUserLocation = true,
  editablePin,
  onMovePin,
  compact = false,
}) => {
  const { t } = useI18n();
  const handleMapClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!onMovePin) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(10, Math.min(90, ((e.clientX - rect.left) / rect.width) * 100));
    const y = Math.max(14, Math.min(86, ((e.clientY - rect.top) / rect.height) * 100));
    onMovePin({ x, y });
  };

  return (
    <div
      onClick={handleMapClick}
      className={`relative w-full overflow-hidden rounded-[24px] bg-[#F3F8F0] select-none ${
        onMovePin ? 'cursor-crosshair' : ''
      }`}
      style={{ height: `${height}px` }}
    >
      {/* Rotated street grid matching Figma Chișinău schematic map */}
      <div
        className="pointer-events-none absolute left-[-64px] top-[-137px] h-[460px] w-[520px]"
        style={{ transform: 'rotate(-19deg)' }}
      >
        {/* Vertical streets */}
        {Array.from({ length: 16 }).map((_, i) => (
          <div
            key={`v-${i}`}
            className="absolute top-0 h-[440px] w-[3px] bg-white"
            style={{ left: `${12 + i * 32}px` }}
          />
        ))}
        {/* Horizontal streets */}
        {Array.from({ length: 19 }).map((_, i) => (
          <div
            key={`h-${i}`}
            className={`absolute left-0 w-[520px] bg-white ${
              i % 3 === 0 ? 'h-[7px]' : 'h-[3px]'
            }`}
            style={{ top: `${i * 24}px` }}
          />
        ))}
        {/* Parks */}
        <div className="absolute left-[84px] top-[82px] h-[112px] w-[123px] rounded-[12px] bg-[#DCECD9]" />
        <div className="absolute left-[225px] top-[92px] h-[40px] w-[59px] rounded-[12px] bg-[#DCECD9]" />
        <div className="absolute left-[332px] top-[122px] h-[68px] w-[65px] rounded-[12px] bg-[#DCECD9]" />
        <div className="absolute left-[103px] top-[225px] h-[52px] w-[60px] rounded-[12px] bg-[#DCECD9]" />
        {/* Lake */}
        <div className="absolute left-[102px] top-[107px] h-[110px] w-[62px] rounded-[31px] bg-[#C9E4F4]" />
        {/* Boulevard */}
        <div className="absolute left-0 top-[145px] h-[7px] w-[510px] bg-white" />
      </div>

      {/* Labels */}
      <span
        className={`pointer-events-none absolute font-bold tracking-[-0.02em] text-[#102D24] ${
          compact ? 'left-[46%] top-[72%] text-[10px]' : 'left-[46%] top-[40%] text-[11px]'
        }`}
      >
        {t('map.centru')}
      </span>
      <span
        className={`pointer-events-none absolute font-semibold text-[#00543B] ${
          compact ? 'left-[3%] top-[80%] text-[10px]' : 'left-[3%] top-[59%] text-[10px]'
        }`}
      >
        {t('map.valeaMorilor')}
      </span>
      <span className="pointer-events-none absolute left-[48%] top-[6%] text-[10px] font-semibold text-[#52665D]/70">
        {t('map.cathedralPark')}
      </span>

      {/* Pulsing user dot */}
      {showUserLocation && (
        <div className="pointer-events-none absolute left-[62%] top-[66%] -translate-x-1/2 -translate-y-1/2">
          <span className="pulse-ring absolute inset-0 rounded-full bg-[#00543B]" />
          <span className="relative block h-[14px] w-[14px] rounded-full border-[3px] border-white bg-[#00543B] shadow-sm" />
        </div>
      )}

      {/* Event Pins */}
      {!editablePin &&
        pins.map((pin) => {
          const isSelected = selectedPinId === pin.id;
          return (
            <motion.button
              key={pin.id}
              type="button"
              whileTap={{ scale: 0.9 }}
              whileHover={{ scale: 1.06 }}
              animate={{ scale: isSelected ? 1.12 : 1 }}
              transition={{ type: 'spring', stiffness: 420, damping: 24 }}
              onClick={(e) => {
                e.stopPropagation();
                onSelectPin?.(pin.id);
              }}
              aria-label={pin.label}
              className="absolute flex h-[42px] w-[42px] -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white text-white shadow-[0_6px_16px_rgba(16,45,36,0.2)] cursor-pointer"
              style={{
                left: `${pin.x}%`,
                top: `${pin.y}%`,
                backgroundColor: pin.color,
              }}
            >
              <Icon name={pin.icon} size={20} />
            </motion.button>
          );
        })}

      {/* Editable meeting point pin */}
      {editablePin && (
        <motion.div
          animate={{ left: `${editablePin.x}%`, top: `${editablePin.y}%` }}
          transition={{ type: 'spring', stiffness: 360, damping: 26 }}
          className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2"
        >
          <motion.div
            animate={{ y: [0, -4, 0] }}
            transition={{ duration: 2, repeat: Infinity, ease: 'easeInOut' }}
            className="flex h-[46px] w-[46px] items-center justify-center rounded-full border-[3px] border-white bg-[#00543B] text-white shadow-[0_8px_22px_rgba(0,84,59,0.35)]"
          >
            <Icon name="location_on" size={24} filled />
          </motion.div>
        </motion.div>
      )}

      {/* Chișinău pill */}
      {showCityPill && (
        <div className="pointer-events-none absolute bottom-[12px] left-[12px] inline-flex h-[38px] items-center gap-[6px] rounded-full bg-white px-3.5 text-[#102D24] shadow-[0_4px_12px_rgba(16,45,36,0.08)]">
          <Icon name="location_on" size={18} />
          <span className="text-[13px] font-bold tracking-[-0.02em]">{t('common.chisinau')}</span>
        </div>
      )}
    </div>
  );
};
