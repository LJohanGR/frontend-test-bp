import { useState, useEffect, useRef, useCallback } from 'react';
import { getCharts, getKPIs, getMapDataFiltered } from '../services/api';

/**
 * useBackendData
 *
 * Debounced bridge between the frontend filter state and the backend.
 * Whenever sessionId, filters, numericRanges or search change, it waits
 * DEBOUNCE_MS and then fires two parallel requests:
 *
 *   POST /session/{id}/charts   → pre-aggregated chart series
 *   POST /session/{id}/map-data → coordinate features filtered (same FilterBody)
 *
 * Returns null for both when sessionId is not set (offline / no upload yet).
 *
 * @param {{ sessionId: string|null, filters: object, numericRanges: object, search: string }} opts
 * @returns {{ chartData, mapData, loading, error, totalMatching }}
 */

const DEBOUNCE_MS = 400;

// ── Filter serialization ─────────────────────────────────────────────────────
/**
 * Convert frontend filter state into the unified FilterBody the backend expects.
 *
 * Shape produced:
 * {
 *   filters: {
 *     "SIGLAS":           ["BBVA", "BANORTE"],          // categorical → string[]
 *     "VALOR CONCLUIDO":  { "min": 500000, "max": 2e6 } // numeric    → { min?, max? }
 *   },
 *   search: "texto libre",   // omitted when empty
 *   limit:  5000,
 *   offset: 0
 * }
 *
 * @param {Record<string, string[]>}              filters
 * @param {Record<string, { min?: number, max?: number }>} numericRanges
 * @param {string}  search
 * @param {number}  [limit=5000]
 * @returns {import('../services/api').FilterBody & { search?: string }}
 */
export function buildFilterBody(filters = {}, numericRanges = {}, search = '', dateRange = {}, limit = 5000) {
  const merged = {};

  // Categorical arrays
  Object.entries(filters).forEach(([col, vals]) => {
    if (Array.isArray(vals) && vals.length) merged[col] = vals;
  });

  // Numeric range objects  { min?, max? }
  Object.entries(numericRanges).forEach(([col, range]) => {
    if (!range) return;
    const entry = {};
    if (range.min !== undefined && range.min !== '') entry.min = Number(range.min);
    if (range.max !== undefined && range.max !== '') entry.max = Number(range.max);
    if (Object.keys(entry).length) merged[col] = entry;
  });

  // Date range — sent as { min: 'YYYY-MM-DD', max: 'YYYY-MM-DD' } on FECHA AVALUO
  if (dateRange?.from || dateRange?.to) {
    const entry = {};
    if (dateRange.from) entry.min = dateRange.from;
    if (dateRange.to) entry.max = dateRange.to;
    merged['FECHA AVALUO'] = entry;
  }

  return {
    filters: merged,
    ...(search?.trim() ? { search: search.trim() } : {}),
    limit,
    offset: 0,
  };
}

// ── Hook ─────────────────────────────────────────────────────────────────────
export function useBackendData({ sessionId, filters, numericRanges, search, dateRange = {} }) {
  const [chartData, setChartData]       = useState(null); // ChartsResponse | null
  const [mapData, setMapData]           = useState(null); // MapDataResponse | null
  const [kpiData, setKpiData]           = useState(null); // KPIsResponse | null
  const [loading, setLoading]           = useState(false);
  const [error, setError]               = useState(null);
  const [totalMatching, setTotalMatching] = useState(null);

  const timerRef = useRef(null);
  // Keep latest sessionId ref so the async callback can check for stale calls
  const sessionRef = useRef(sessionId);
  useEffect(() => { sessionRef.current = sessionId; }, [sessionId]);

  const fetchData = useCallback(async (sid, filterBody) => {
    setLoading(true);
    setError(null);

    // Build map filter body with a higher limit — same filters, just more points
    const mapFilterBody = { ...filterBody, limit: 5000 };

    const [chartsResult, mapResult, kpisResult] = await Promise.allSettled([
      getCharts(sid, filterBody),
      getMapDataFiltered(sid, mapFilterBody),
      getKPIs(sid, filterBody),
    ]);

    // Discard if a newer call has already replaced the session
    if (sessionRef.current !== sid) return;

    if (chartsResult.status === 'fulfilled') {
      setChartData(chartsResult.value);
      setTotalMatching(chartsResult.value?.total_matching ?? null);
    } else {
      console.warn('[useBackendData] /charts failed:', chartsResult.reason?.message);
      setError(chartsResult.reason?.message ?? 'Error al cargar gráficas');
    }

    if (mapResult.status === 'fulfilled') {
      setMapData(mapResult.value);
    } else {
      console.warn('[useBackendData] /map-data failed:', mapResult.reason?.message);
    }

    if (kpisResult.status === 'fulfilled') {
      setKpiData(kpisResult.value);
    } else {
      console.warn('[useBackendData] /kpis failed:', kpisResult.reason?.message);
    }

    setLoading(false);
  }, []);

  useEffect(() => {
    if (!sessionId) {
      setChartData(null);
      setMapData(null);
      setKpiData(null);
      setTotalMatching(null);
      return;
    }

    clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      const filterBody = buildFilterBody(filters, numericRanges, search, dateRange);
      fetchData(sessionId, filterBody);
    }, DEBOUNCE_MS);

    return () => clearTimeout(timerRef.current);
  }, [sessionId, filters, numericRanges, search, dateRange, fetchData]);

  return { chartData, mapData, kpiData, loading, error, totalMatching };
}
