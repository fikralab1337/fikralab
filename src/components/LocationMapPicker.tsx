import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { LocateFixed, MapPin, Search, WifiOff } from 'lucide-react';
import { useI18n } from '../i18n';

interface LocationMapPickerProps {
  latitude: string;
  longitude: string;
  onSelectLocation: (lat: string, lng: string, label?: string) => void;
}

interface SearchResultItem {
  display_name: string;
  lat: string;
  lon: string;
}

const PIN_ICON = L.divIcon({
  className: 'fikralab-map-pin',
  html: `<div style="width:28px;height:28px;display:flex;align-items:center;justify-content:center;filter:drop-shadow(0 3px 6px rgba(15,23,42,0.4));"><svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 24 24" fill="#2563EB" stroke="#FFFFFF" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3" fill="#F59E0B" stroke="#FFFFFF"/></svg></div>`,
  iconSize: [28, 28],
  iconAnchor: [14, 27],
});

function parseCoord(raw: string, fallback: number): number {
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) ? n : fallback;
}

export function LocationMapPicker({
  latitude,
  longitude,
  onSelectLocation,
}: LocationMapPickerProps) {
  const { t } = useI18n();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [searching, setSearching] = useState(false);
  const [results, setResults] = useState<SearchResultItem[]>([]);
  const [locating, setLocating] = useState(false);
  const [mapNotice, setMapNotice] = useState<string | null>(null);
  const [isOnline, setIsOnline] = useState<boolean>(() =>
    typeof navigator === 'undefined' ? true : navigator.onLine !== false
  );

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const onSelectRef = useRef(onSelectLocation);
  onSelectRef.current = onSelectLocation;

  const latNum = Math.max(-85, Math.min(85, parseCoord(latitude, 33.5731)));
  const lngNum = Math.max(-180, Math.min(180, parseCoord(longitude, -7.5898)));

  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [latNum, lngNum],
      zoom: 13,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    const marker = L.marker([latNum, lngNum], {
      icon: PIN_ICON,
      draggable: true,
    }).addTo(map);

    marker.on('dragend', () => {
      const pos = marker.getLatLng();
      onSelectRef.current(pos.lat.toFixed(6), pos.lng.toFixed(6));
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const { lat, lng } = e.latlng;
      marker.setLatLng([lat, lng]);
      onSelectRef.current(lat.toFixed(6), lng.toFixed(6));
    });

    mapRef.current = map;
    markerRef.current = marker;

    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);

    return () => {
      window.clearTimeout(timer);
      map.remove();
      mapRef.current = null;
      markerRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    const marker = markerRef.current;
    if (!map || !marker) return;
    const cur = marker.getLatLng();
    if (Math.abs(cur.lat - latNum) > 0.0001 || Math.abs(cur.lng - lngNum) > 0.0001) {
      marker.setLatLng([latNum, lngNum]);
      map.panTo([latNum, lngNum]);
    }
  }, [latNum, lngNum]);

  const handleSearch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isOnline) {
      setMapNotice(t.qrStudio.mapPicker.offlineHint);
      return;
    }
    const q = searchQuery.trim();
    if (!q) return;
    setSearching(true);
    setMapNotice(null);
    setResults([]);
    try {
      const res = await fetch(
        `https://nominatim.openstreetmap.org/search?format=json&limit=5&q=${encodeURIComponent(q)}`,
        {
          headers: { Accept: 'application/json' },
        }
      );
      if (!res.ok) throw new Error('Search failed');
      const data = (await res.json()) as SearchResultItem[];
      if (!Array.isArray(data) || data.length === 0) {
        setMapNotice(t.qrStudio.mapPicker.noResults);
      } else {
        setResults(data);
      }
    } catch {
      setMapNotice(t.qrStudio.mapPicker.searchError);
    } finally {
      setSearching(false);
    }
  };

  const handlePickResult = (item: SearchResultItem) => {
    const nextLat = Number.parseFloat(item.lat).toFixed(6);
    const nextLng = Number.parseFloat(item.lon).toFixed(6);
    const shortLabel = item.display_name.split(',').slice(0, 2).join(',').trim();
    setResults([]);
    setSearchQuery(shortLabel);
    onSelectLocation(nextLat, nextLng, shortLabel);
    if (mapRef.current && markerRef.current) {
      const nLat = Number.parseFloat(nextLat);
      const nLng = Number.parseFloat(nextLng);
      markerRef.current.setLatLng([nLat, nLng]);
      mapRef.current.setView([nLat, nLng], 15);
    }
  };

  const handleUseMyLocation = () => {
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setMapNotice(t.qrStudio.mapPicker.gpsUnavailable);
      return;
    }
    setLocating(true);
    setMapNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const nextLat = pos.coords.latitude.toFixed(6);
        const nextLng = pos.coords.longitude.toFixed(6);
        onSelectLocation(nextLat, nextLng);
        if (mapRef.current && markerRef.current) {
          markerRef.current.setLatLng([pos.coords.latitude, pos.coords.longitude]);
          mapRef.current.setView([pos.coords.latitude, pos.coords.longitude], 15);
        }
        setLocating(false);
      },
      () => {
        setMapNotice(t.qrStudio.mapPicker.gpsUnavailable);
        setLocating(false);
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  return (
    <div className="space-y-2.5">
      <div className="flex flex-col sm:flex-row gap-2">
        <form onSubmit={handleSearch} className="flex-1 flex gap-1.5 min-w-0">
          <div className="relative flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute top-1/2 -translate-y-1/2 start-2.5 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.qrStudio.mapPicker.searchPlaceholder}
              className="w-full ps-8 pe-3 py-2 text-xs bg-white dark:bg-slate-950 border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-blue-600"
            />
          </div>
          <button
            type="submit"
            disabled={searching}
            className="px-3 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-60 rounded-lg transition-colors shrink-0 whitespace-nowrap"
          >
            {searching ? t.common.loading : t.common.search}
          </button>
        </form>

        <button
          type="button"
          onClick={handleUseMyLocation}
          disabled={locating}
          className="inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-60 rounded-lg transition-colors shrink-0 whitespace-nowrap"
        >
          <LocateFixed className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
          <span>{locating ? t.common.loading : t.qrStudio.mapPicker.useMyLocation}</span>
        </button>
      </div>

      {results.length > 0 && (
        <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 divide-y divide-slate-100 dark:divide-slate-800 max-h-40 overflow-y-auto shadow-sm">
          {results.map((item, idx) => (
            <button
              key={`${item.lat}-${item.lon}-${idx}`}
              type="button"
              onClick={() => handlePickResult(item)}
              className="w-full px-3 py-2 flex items-start gap-2 text-xs text-start hover:bg-blue-50 dark:hover:bg-blue-950/40 text-slate-700 dark:text-slate-200 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400 shrink-0 mt-0.5" />
              <span className="line-clamp-2">{item.display_name}</span>
            </button>
          ))}
        </div>
      )}

      {!isOnline && (
        <div className="px-3 py-2 rounded-lg border border-amber-200 dark:border-amber-800/70 bg-amber-50/80 dark:bg-amber-950/35 text-xs text-amber-800 dark:text-amber-200 flex items-center gap-2">
          <WifiOff className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
          <span>{t.qrStudio.mapPicker.offlineHint}</span>
        </div>
      )}

      {mapNotice && (
        <p className="text-xs text-amber-700 dark:text-amber-400">{mapNotice}</p>
      )}

      <div className="relative rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden bg-slate-100 dark:bg-slate-950">
        <div ref={mapContainerRef} className="w-full h-56 sm:h-64 md:h-72 z-0" />
      </div>

      <p className="text-[11px] text-slate-500 dark:text-slate-400">
        {t.qrStudio.mapPicker.tapOrDragHint}
      </p>
    </div>
  );
}
