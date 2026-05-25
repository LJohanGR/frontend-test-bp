import { useState, useCallback, useRef } from 'react';
import {
  checkHealth,
  uploadCSV,
  fetchCatalogs,
  getMapData,
  filterData,
  deleteSession,
} from '../services/api';

/**
 * Manages the backend session lifecycle.
 *
 * Flow:
 *  1. initBackend()   — checks /health and pre-loads global catalogs.
 *  2. uploadFile(file) — POST /upload → stores session_id, profile, catalogs.
 *  3. fetchMapData()  — GET /session/{id}/map-data (uses stored session).
 *  4. filterServerSide(filters, limit, offset) — POST /session/{id}/filter.
 *  5. clearSession()  — DELETE /session/{id} + reset state.
 *
 * If the backend is unavailable, all operations degrade gracefully so the
 * dashboard continues working with client-side data only.
 */
export function useProfile() {
  const [sessionId, setSessionId] = useState(null);
  const [profile, setProfile] = useState(null);       // FullProfileResponse | null
  const [catalogs, setCatalogs] = useState(null);     // Record<string, Record<string,string>> | null
  const [backendAvailable, setBackendAvailable] = useState(null); // null = unknown
  const [uploadLoading, setUploadLoading] = useState(false);
  const [uploadError, setUploadError] = useState(null);

  // Keep a ref to session_id so callbacks always see the latest value
  const sessionIdRef = useRef(null);
  const setSession = (id) => { sessionIdRef.current = id; setSessionId(id); };

  /**
   * Check backend health and, if available, pre-load global catalogs.
   * Call once on app mount. Safe to call multiple times.
   */
  const initBackend = useCallback(async () => {
    const alive = await checkHealth();
    setBackendAvailable(alive);
    if (!alive) return;
    try {
      const data = await fetchCatalogs();
      // Only set catalogs from /catalogs if no upload session has set them yet
      setCatalogs((prev) => prev ?? data.catalogs ?? null);
    } catch (e) {
      console.warn('[useProfile] Could not load global catalogs:', e.message);
    }
  }, []);

  /**
   * Upload a CSV File to the backend.
   * On success, stores session_id, full profile, and embedded catalogs.
   * @param {File} file
   * @returns {Promise<import('../services/api').FullProfileResponse|null>}
   */
  const uploadFile = useCallback(async (file) => {
    if (!backendAvailable) return null;
    setUploadLoading(true);
    setUploadError(null);
    try {
      const result = await uploadCSV(file);
      setSession(result.session_id);
      setProfile(result);
      // The upload response embeds catalogs — use them (richer than global ones)
      if (result.catalogs && Object.keys(result.catalogs).length > 0) {
        setCatalogs(result.catalogs);
      }
      return result;
    } catch (e) {
      setUploadError(e.message);
      console.warn('[useProfile] Upload failed:', e.message);
      return null;
    } finally {
      setUploadLoading(false);
    }
  }, [backendAvailable]);

  /**
   * Fetch coordinate features for the Leaflet map from the server.
   * Falls back to null if no active session.
   * @param {{ latCol?: string, lonCol?: string, limit?: number }} [opts]
   * @returns {Promise<import('../services/api').MapDataResponse|null>}
   */
  const fetchMapData = useCallback(async (opts) => {
    const id = sessionIdRef.current;
    if (!id) return null;
    try {
      return await getMapData(id, opts);
    } catch (e) {
      console.warn('[useProfile] Map data fetch failed:', e.message);
      return null;
    }
  }, []);

  /**
   * Apply filters server-side and receive matching rows.
   * @param {Record<string, unknown>} filters
   * @param {number} [limit=100]
   * @param {number} [offset=0]
   * @returns {Promise<import('../services/api').FilterResponse|null>}
   */
  const filterServerSide = useCallback(async (filters, limit = 100, offset = 0) => {
    const id = sessionIdRef.current;
    if (!id) return null;
    try {
      return await filterData(id, filters, limit, offset);
    } catch (e) {
      console.warn('[useProfile] Server-side filter failed:', e.message);
      return null;
    }
  }, []);

  /**
   * Delete the current session from the server and reset all state.
   */
  const clearSession = useCallback(async () => {
    const id = sessionIdRef.current;
    if (id) {
      try { await deleteSession(id); } catch { /* ignore — server may have already expired */ }
    }
    setSession(null);
    setProfile(null);
    setUploadError(null);
    // Keep catalogs — they stay useful for the next upload
  }, []);

  return {
    sessionId,
    profile,
    catalogs,
    backendAvailable,
    uploadLoading,
    uploadError,
    initBackend,
    uploadFile,
    fetchMapData,
    filterServerSide,
    clearSession,
  };
}

