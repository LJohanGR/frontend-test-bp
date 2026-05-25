/**
 * api.js — FastAPI integration layer.
 *
 * Backend: CSV Profiling API (OpenAPI 3.1.0)
 *
 * ──────────────────────────────────────────────────────────
 * Session-based flow
 * ──────────────────────────────────────────────────────────
 *  1. POST /upload          → FullProfileResponse (includes session_id + catalogs)
 *  2. GET  /session/{id}    → SessionInfo
 *  3. GET  /session/{id}/profile   → FullProfileResponse (re-fetch profile)
 *  4. GET  /session/{id}/metrics   → MetricsResponse
 *  5. POST /session/{id}/filter    → FilterResponse (server-side filtered rows)
 *  6. GET  /session/{id}/data      → DataResponse   (paginated raw rows)
 *  7. GET  /session/{id}/map-data  → MapDataResponse (lat/lon features)
 *  8. GET  /session/{id}/decode/{column} → DecodeResponse (catalog distribution)
 *  9. GET  /catalogs        → CatalogInfo (global catalog lookup tables)
 * 10. GET  /health          → { status: "ok" }
 * 11. DELETE /session/{id} → cleanup
 *
 * ──────────────────────────────────────────────────────────
 * Shape definitions (JSDoc — mirrors Pydantic models)
 * ──────────────────────────────────────────────────────────
 *
 * @typedef {'numeric'|'categorical'|'text'|'datetime'|'boolean'} ColumnType
 *
 * @typedef {Object} ColumnProfile
 * @property {ColumnType}  type
 * @property {number}      n_unique
 * @property {number}      n_missing
 * @property {number}      pct_missing
 * @property {number}     [mean]
 * @property {number}     [std]
 * @property {number}     [min]
 * @property {number}     [max]
 * @property {{ p25: number, p50: number, p75: number }} [percentiles]
 * @property {{ edges: number[], counts: number[] }} [histogram]
 * @property {Record<string, number>} [value_counts]
 *
 * @typedef {Object} FullProfileResponse
 * @property {string}   session_id
 * @property {string}   filename
 * @property {[number, number]} shape
 * @property {number}   duplicates_count
 * @property {number}   memory_mb
 * @property {string[]} suggested_filters
 * @property {Record<string, ColumnProfile>} columns
 * @property {Record<string, Record<string, string>>} catalogs
 *
 * @typedef {Object} SessionInfo
 * @property {string} session_id
 * @property {string} filename
 * @property {number} row_count
 * @property {number} column_count
 * @property {string} created_at
 * @property {string} expires_at
 *
 * @typedef {Object} MetricsResponse
 * @property {string}   session_id
 * @property {number}   total_rows
 * @property {number}   total_columns
 * @property {Record<string, number>} null_summary
 * @property {string[]} numeric_columns
 * @property {string[]} categorical_columns
 * @property {string[]} datetime_columns
 *
 * @typedef {Object} FilterBody
 * @property {Record<string, unknown>} filters  - e.g. { "SIGLAS": ["BBVA", "BANORTE"] }
 * @property {number} limit
 * @property {number} offset
 *
 * @typedef {Object} FilterResponse
 * @property {string}  session_id
 * @property {number}  total_matching
 * @property {number}  returned
 * @property {number}  offset
 * @property {Record<string, unknown>[]} data
 *
 * @typedef {Object} DataResponse
 * @property {string}  session_id
 * @property {number}  total_rows
 * @property {number}  returned
 * @property {number}  offset
 * @property {Record<string, unknown>[]} data
 *
 * @typedef {Object} MapDataResponse
 * @property {string}  session_id
 * @property {string|null} lat_column
 * @property {string|null} lon_column
 * @property {Record<string, unknown>[]} features
 *
 * @typedef {Object} DecodeDistributionItem
 * @property {string} code
 * @property {string} label
 * @property {number} count
 * @property {number} pct
 *
 * @typedef {Object} DecodeResponse
 * @property {string} column
 * @property {string} catalog_key
 * @property {DecodeDistributionItem[]} distribution
 *
 * @typedef {Object} ChartsResponse
 * @property {number}  total_matching
 * @property {{ name: string, count: number, avg_valor: number }[]} by_institution
 * @property {{ code: string, label: string, avg_valor: number, count: number }[]} by_clase
 * @property {{ code: string, label: string, avg_m2: number, count: number }[]}    by_grupo
 * @property {{ x: number, y: number, clase: string }[]} scatter
 *
 * @typedef {Object} CatalogInfo
 * @property {Record<string, Record<string, string>>} catalogs
 */

const BASE_URL = import.meta.env.VITE_API_URL;

/** @param {string} path @param {RequestInit} [init] */
async function apiFetch(path, init) {
  const res = await fetch(`${BASE_URL}${path}`, init);
  if (!res.ok) {
    let detail = res.statusText;
    try { detail = (await res.json()).detail ?? detail; } catch { /* ignore */ }
    throw new Error(`[${res.status}] ${path}: ${detail}`);
  }
  // 204 / DELETE may have no body
  const ct = res.headers.get('content-type') ?? '';
  return ct.includes('application/json') ? res.json() : null;
}

// ── Health ────────────────────────────────────────────────

/** Returns true if backend is reachable; never throws. */
export async function checkHealth() {
  try {
    const res = await fetch(`${BASE_URL}/health`, { signal: AbortSignal.timeout(3000) });
    return res.ok;
  } catch {
    return false;
  }
}

// ── Upload ────────────────────────────────────────────────

/**
 * Upload a CSV file. Creates a server session and returns a full profile.
 * @param {File} file
 * @returns {Promise<FullProfileResponse>}
 */
export async function uploadCSV(file) {
  const body = new FormData();
  body.append('file', file);
  return apiFetch('/upload', { method: 'POST', body });
}

// ── Session ───────────────────────────────────────────────

/**
 * @param {string} sessionId
 * @returns {Promise<SessionInfo>}
 */
export async function getSession(sessionId) {
  return apiFetch(`/session/${encodeURIComponent(sessionId)}`);
}

/**
 * Delete a session and free server memory.
 * @param {string} sessionId
 */
export async function deleteSession(sessionId) {
  return apiFetch(`/session/${encodeURIComponent(sessionId)}`, { method: 'DELETE' });
}

// ── Profile ───────────────────────────────────────────────

/**
 * Re-fetch the full profile for an existing session.
 * @param {string} sessionId
 * @returns {Promise<FullProfileResponse>}
 */
export async function getProfile(sessionId) {
  return apiFetch(`/session/${encodeURIComponent(sessionId)}/profile`);
}

// ── Metrics ───────────────────────────────────────────────

/**
 * @param {string} sessionId
 * @returns {Promise<MetricsResponse>}
 */
export async function getMetrics(sessionId) {
  return apiFetch(`/session/${encodeURIComponent(sessionId)}/metrics`);
}

// ── Filter (server-side) ──────────────────────────────────

/**
 * Apply filters server-side and receive matching rows.
 * @param {string} sessionId
 * @param {Record<string, unknown>} filters
 * @param {number} [limit=100]
 * @param {number} [offset=0]
 * @returns {Promise<FilterResponse>}
 */
export async function filterData(sessionId, filters = {}, limit = 100, offset = 0) {
  return apiFetch(`/session/${encodeURIComponent(sessionId)}/filter`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ filters, limit, offset }),
  });
}

/**
 * Filter data using a full FilterBody object (supports search, date ranges, etc.)
 * @param {string} sessionId
 * @param {import('../hooks/useBackendData').FilterBody} filterBody
 * @returns {Promise<FilterResponse>}
 */
export async function filterDataFull(sessionId, filterBody) {
  return apiFetch(`/session/${encodeURIComponent(sessionId)}/filter`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(filterBody),
  });
}

// ── Data (paginated) ──────────────────────────────────────

/**
 * Fetch raw paginated rows from a session.
 * @param {string} sessionId
 * @param {number} [limit=100]
 * @param {number} [offset=0]
 * @returns {Promise<DataResponse>}
 */
export async function getData(sessionId, limit = 100, offset = 0) {
  const params = new URLSearchParams({ limit: String(limit), offset: String(offset) });
  return apiFetch(`/session/${encodeURIComponent(sessionId)}/data?${params}`);
}

// ── KPIs (server-side scalar metrics) ───────────────────

/**
 * Get five scalar KPIs calculated over the filtered dataset.
 * @param {string} sessionId
 * @param {FilterBody} filterBody
 * @returns {Promise<KPIsResponse>}
 */
export async function getKPIs(sessionId, filterBody) {
  return apiFetch(`/session/${encodeURIComponent(sessionId)}/kpis`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(filterBody),
  });
}

// ── Charts (server-side aggregations) ────────────────────

/**
 * Get pre-aggregated chart data for the active filter state.
 * Accepts the same FilterBody used by /filter, returns ChartsResponse.
 * @param {string} sessionId
 * @param {FilterBody} filterBody
 * @returns {Promise<ChartsResponse>}
 */
export async function getCharts(sessionId, filterBody) {
  return apiFetch(`/session/${encodeURIComponent(sessionId)}/charts`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(filterBody),
  });
}

// ── Map data ──────────────────────────────────────────────

/**
 * Fetch coordinate features for map rendering.
 * @param {string} sessionId
 * @param {{ latCol?: string, lonCol?: string, limit?: number }} [opts]
 * @returns {Promise<MapDataResponse>}
 */
export async function getMapData(sessionId, { latCol, lonCol, limit = 5000 } = {}) {
  const params = new URLSearchParams({ limit: String(limit) });
  if (latCol) params.set('lat_col', latCol);
  if (lonCol) params.set('lon_col', lonCol);
  return apiFetch(`/session/${encodeURIComponent(sessionId)}/map-data?${params}`);
}

/**
 * Fetch coordinate features filtered by the active filter state.
 * Mirrors POST /session/{id}/charts body; backend applies same filter logic.
 * @param {string} sessionId
 * @param {FilterBody} filterBody
 * @param {{ latCol?: string, lonCol?: string }} [opts]
 * @returns {Promise<MapDataResponse>}
 */
export async function getMapDataFiltered(sessionId, filterBody, { latCol, lonCol } = {}) {
  const params = new URLSearchParams();
  if (latCol) params.set('lat_col', latCol);
  if (lonCol) params.set('lon_col', lonCol);
  const qs = params.toString() ? `?${params}` : '';
  return apiFetch(`/session/${encodeURIComponent(sessionId)}/map-data${qs}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(filterBody),
  });
}

// ── Decode column ─────────────────────────────────────────

/**
 * Get the decoded distribution of a coded column.
 * @param {string} sessionId
 * @param {string} column
 * @param {string} [catalogKey]
 * @returns {Promise<DecodeResponse>}
 */
export async function decodeColumn(sessionId, column, catalogKey) {
  const params = new URLSearchParams();
  if (catalogKey) params.set('catalog_key', catalogKey);
  return apiFetch(
    `/session/${encodeURIComponent(sessionId)}/decode/${encodeURIComponent(column)}?${params}`
  );
}

// ── Catalogs (global) ─────────────────────────────────────

/**
 * Fetch the global catalog lookup tables loaded at server startup.
 * Note: POST /upload already embeds catalogs in its response,
 * so this is only needed when no session has been created yet.
 * @returns {Promise<CatalogInfo>}
 */
export async function fetchCatalogs() {
  return apiFetch('/catalogs', { signal: AbortSignal.timeout(5000) });
}

