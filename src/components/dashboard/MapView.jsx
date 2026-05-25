import { useEffect, useMemo, useRef } from 'react';
import { MapContainer, TileLayer, CircleMarker, Popup, useMap } from 'react-leaflet';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';

// ── Fix missing Leaflet default marker images in Vite ────────────────────
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({ iconUrl: markerIcon, iconRetinaUrl: markerIcon2x, shadowUrl: markerShadow });

// ── Brand palette for CLASE codes ─────────────────────────────────────────
const CLASE_COLOR = {
  '1': '#8AA0CA', // cool-navy
  '2': '#0CA036', // success green
  '3': '#0875E3', // blue-p
  '4': '#C0CA33', // warning yellow
  '5': '#FE2B7C', // pink-p
};

function getColor(row) {
  return CLASE_COLOR[String(row['CLASE'])] ?? '#8D9398';
}

function formatMXN(val) {
  const n = Number(val);
  if (isNaN(n)) return val ?? '—';
  return new Intl.NumberFormat('es-MX', { style: 'currency', currency: 'MXN', maximumFractionDigits: 0 }).format(n);
}

// ── Auto-fit bounds to visible markers ──────────────────────────────────
function FitBounds({ points }) {
  const map = useMap();
  useEffect(() => {
    if (!points.length) return;
    const bounds = L.latLngBounds(points.map((p) => [p.lat, p.lng]));
    map.fitBounds(bounds, { padding: [40, 40], maxZoom: 13 });
  }, [map, points]);
  return null;
}

const MAX_PINS = 2000; // client-side performance guard when using raw rows

/**
 * MapView — renders appraisal records as circle markers on an OpenStreetMap base.
 *
 * Props:
 *   mapData  — MapDataResponse from backend { lat_column, lon_column, features }.
 *              When present, `features` are used directly (no client-side filtering).
 *   rows     — Raw filtered rows used as fallback when mapData is null.
 *   catalogs — Code→label lookup tables.
 *   loading  — Whether backend data is still fetching.
 *
 * Color-coded by CLASE. Popup shows key appraisal fields.
 *
 * TODO: add marker clustering (@changey/react-leaflet-markercluster) for >500 points.
 * TODO: add choropleth layer for municipality-level aggregations (GeoJSON).
 * TODO: support heatmap layer (leaflet.heat) for density visualization.
 * TODO: add legend component for CLASE color coding.
 */
export default function MapView({ mapData, rows = [], catalogs, loading }) {
  const validPoints = useMemo(() => {
    // ── Backend path: use features from MapDataResponse ──────────────────
    if (mapData?.features?.length) {
      const latCol = mapData.lat_column;
      const lonCol = mapData.lon_column;
      return mapData.features
        .map((f) => ({
          lat: parseFloat(f[latCol]),
          lng: parseFloat(f[lonCol]),
          row: f,
        }))
        .filter((p) => !isNaN(p.lat) && !isNaN(p.lng) && p.lat !== 0 && p.lng !== 0);
    }

    // ── Client-side fallback: extract from raw rows ───────────────────────
    return rows
      .filter((r) => {
        const lat = parseFloat(r['LATITUD']);
        const lng = parseFloat(r['LONGITUD']);
        return !isNaN(lat) && !isNaN(lng) && lat !== 0 && lng !== 0;
      })
      .slice(0, MAX_PINS)
      .map((r) => ({
        lat: parseFloat(r['LATITUD']),
        lng: parseFloat(r['LONGITUD']),
        row: r,
      }));
  }, [mapData, rows]);

  const translate = (field, code) => catalogs?.[field]?.[String(code)] ?? code;

  if (loading && !validPoints.length) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--fg-3)', fontSize: 'var(--fs-sm)' }}>
        Cargando datos del mapa…
      </div>
    );
  }

  if (!validPoints.length) {
    return (
      <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--fg-3)', fontSize: 'var(--fs-sm)' }}>
        No records with valid coordinates found.
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', flex: 1, minHeight: 0 }}>
      {rows.length > MAX_PINS && (
        <div style={{ position: 'absolute', top: 8, right: 8, zIndex: 1000, background: 'var(--depth-9)', color: 'var(--depth-3)', padding: '4px 10px', borderRadius: 'var(--r-pill)', fontSize: 'var(--fs-xs)', fontFamily: 'var(--font-ui)' }}>
          Showing first {MAX_PINS.toLocaleString()} of {rows.length.toLocaleString()} records
        </div>
      )}

      {/* CLASE legend */}
      <div style={{ position: 'absolute', bottom: 24, left: 8, zIndex: 1000, background: 'var(--depth-9)', color: 'var(--fg-inverse)', padding: '8px 12px', borderRadius: 'var(--r-md)', fontSize: 'var(--fs-xs)', fontFamily: 'var(--font-ui)', boxShadow: 'var(--shadow-3)' }}>
        <div style={{ fontWeight: 600, marginBottom: 4, color: 'var(--fg-inverse-2)' }}>Clase</div>
        {Object.entries(CLASE_COLOR).map(([code, color]) => (
          <div key={code} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 2 }}>
            <span style={{ width: 10, height: 10, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
            <span>{translate('CLASE', code)}</span>
          </div>
        ))}
      </div>

      <MapContainer
        style={{ height: '100%', width: '100%', minHeight: 400 }}
        center={[23.5, -102]}
        zoom={5}
        scrollWheelZoom
      >
        <TileLayer
          url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
          attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'
        />
        <FitBounds points={validPoints} />
        {validPoints.map((p, i) => (
          <CircleMarker
            key={i}
            center={[p.lat, p.lng]}
            radius={6}
            pathOptions={{
              fillColor: getColor(p.row),
              fillOpacity: 0.85,
              color: '#fff',
              weight: 1,
            }}
          >
            <Popup>
              <div style={{ fontFamily: 'var(--font-ui)', fontSize: 12, minWidth: 200 }}>
                <strong style={{ display: 'block', marginBottom: 4, fontSize: 13 }}>
                  {p.row['Colonia'] ?? '—'} · {p.row['CP']}
                </strong>
                <table style={{ borderCollapse: 'collapse', width: '100%' }}>
                  {[
                    ['Clase', translate('CLASE', p.row['CLASE'])],
                    ['Institución', p.row['SIGLAS']],
                    ['Valor concluido', formatMXN(p.row['VALOR CONCLUIDO'])],
                    ['$/m² SV', formatMXN(p.row['$M2 SV'])],
                    ['Terreno', `${p.row['SUP TERRENO']} m²`],
                    ['Construida', `${p.row['SUP CONSTRUIDA']} m²`],
                    ['Recámaras', p.row['RECAMARAS']],
                    ['Estado', translate('ID ENTIDAD', p.row['ID ENTIDAD'])],
                    ['Fecha avalúo', p.row['FECHA AVALUO']],
                  ].map(([label, val]) => (
                    <tr key={label}>
                      <td style={{ color: '#666', paddingRight: 8, whiteSpace: 'nowrap' }}>{label}</td>
                      <td style={{ fontWeight: 500 }}>{val}</td>
                    </tr>
                  ))}
                </table>
              </div>
            </Popup>
          </CircleMarker>
        ))}
      </MapContainer>
    </div>
  );
}
