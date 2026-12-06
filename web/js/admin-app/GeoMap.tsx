import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Map as MapLibreMap, Marker, Popup, setWorkerUrl } from 'maplibre-gl';
import { Globe } from 'lucide-react';

function configureMapLibreWorker() {
  if (typeof window === 'undefined') return;
  try {
    const base = typeof document !== 'undefined' && document.baseURI ? document.baseURI : window.location.href;
    setWorkerUrl(new URL('assets/maplibre-gl-worker.mjs', base).href);
  } catch {
    setWorkerUrl('/assets/maplibre-gl-worker.mjs');
  }
}

const COUNTRY_CENTROIDS: Record<string, [number, number]> = {
  US: [-98.5795, 39.8283],
  GB: [-3.436, 55.3781],
  CA: [-106.3468, 56.1304],
  DE: [10.4515, 51.1657],
  FR: [2.2137, 46.2276],
  NG: [8.6753, 9.082],
  GH: [-1.0232, 7.9465],
  KE: [37.9062, -0.0236],
  ZA: [22.9375, -30.5595],
  IN: [78.9629, 20.5937],
  JP: [138.2529, 36.2048],
  AU: [133.7751, -25.2744],
  BR: [-51.9253, -14.235],
  ES: [-3.7492, 40.4637],
  NL: [5.2913, 52.1326],
  SE: [18.6435, 60.1282],
  AE: [53.8478, 23.4241],
  SG: [103.8198, 1.3521],
  KR: [127.7669, 35.9078],
  MX: [-102.5528, 23.6345],
};

export interface GeoPoint {
  country_code: string;
  country: string;
  users_count: number;
  lat: number | null;
  lng: number | null;
}

export function GeoMap({ data }: { data: GeoPoint[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [mapFailed, setMapFailed] = useState(false);

  const mappablePoints = useMemo(() => {
    return data
      .map((item) => {
        const code = (item.country_code || '').toUpperCase();
        const fallback = COUNTRY_CENTROIDS[code];
        const lat = item.lat !== null && item.lat !== undefined ? Number(item.lat) : fallback?.[1] ?? null;
        const lng = item.lng !== null && item.lng !== undefined ? Number(item.lng) : fallback?.[0] ?? null;
        if (lat === null || lng === null || Number.isNaN(lat) || Number.isNaN(lng)) return null;
        return { ...item, lat, lng };
      })
      .filter((x): x is GeoPoint & { lat: number; lng: number } => x !== null);
  }, [data]);

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    let map: MapLibreMap | null = null;
    try {
      configureMapLibreWorker();
      map = new MapLibreMap({
        container: el,
        style: {
          version: 8,
          sources: {
            carto: {
              type: 'raster',
              tiles: ['https://a.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}.png'],
              tileSize: 256,
              attribution: '&copy; OpenStreetMap &copy; CARTO',
            },
          },
          layers: [
            {
              id: 'carto-dark',
              type: 'raster',
              source: 'carto',
              minzoom: 0,
              maxzoom: 18,
            },
          ],
        },
        center: mappablePoints[0] ? [mappablePoints[0].lng, mappablePoints[0].lat] : [8, 22],
        zoom: 1.35,
        attributionControl: false,
      });

      map.on('error', (evt: { error?: { message?: string } }) => {
        const msg = String(evt?.error?.message || '');
        if (/webgl|worker/i.test(msg)) {
          setMapFailed(true);
        }
      });

      mappablePoints.forEach((pt) => {
        const markerEl = document.createElement('div');
        const size = Math.min(28, 12 + Math.sqrt(pt.users_count) * 3);
        markerEl.style.width = `${size}px`;
        markerEl.style.height = `${size}px`;
        markerEl.style.borderRadius = '9999px';
        markerEl.style.background = 'rgba(56, 189, 248, 0.85)';
        markerEl.style.border = '2px solid #04131d';
        markerEl.style.boxShadow = '0 0 12px rgba(56, 189, 248, 0.5)';

        const popup = new Popup({ offset: 12 }).setHTML(
          `<div style="color:#111;font-size:12px;font-weight:600;padding:2px 4px;">${pt.country}: ${pt.users_count} user(s)</div>`
        );

        new Marker({ element: markerEl })
          .setLngLat([pt.lng, pt.lat])
          .setPopup(popup)
          .addTo(map!);
      });
    } catch {
      setMapFailed(true);
    }

    return () => {
      try {
        map?.remove();
      } catch {
        // ignore cleanup errors
      }
    };
  }, [mappablePoints]);

  return (
    <div className="bg-[#111114] border border-[#24242b] rounded-xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-white">Geographic User Distribution</h3>
          <p className="text-xs text-[#8f8f9b]">Grouped directly from MySQL user location & IP country records</p>
        </div>
        <Globe className="w-4 h-4 text-[#38bdf8]" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 items-stretch">
        <div className="lg:col-span-2 relative h-60 rounded-lg overflow-hidden border border-[#24242b] bg-[#0b0b0e]">
          {mapFailed ? (
            <div className="h-full flex flex-col items-center justify-center text-xs text-[#8f8f9b] p-4 text-center">
              WebGL map unavailable in this browser context. Country metrics are displayed alongside.
            </div>
          ) : (
            <div ref={containerRef} className="w-full h-full" />
          )}
        </div>

        <div className="rounded-lg border border-[#24242b] bg-[#141418] p-3 flex flex-col gap-2 max-h-60 overflow-y-auto">
          <div className="text-[11px] uppercase tracking-wider font-semibold text-[#8f8f9b] pb-1 border-b border-[#24242b]">
            Regions in Database
          </div>
          {!data.length ? (
            <div className="text-xs text-[#787885] py-6 text-center">No location records recorded yet.</div>
          ) : (
            data.map((row) => (
              <div key={`${row.country_code}-${row.country}`} className="flex items-center justify-between text-xs py-1">
                <span className="text-[#e4e4e7] truncate pr-2">
                  {row.country} <span className="text-[#787885]">({row.country_code})</span>
                </span>
                <span className="font-semibold text-white tabular-nums">{row.users_count}</span>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
