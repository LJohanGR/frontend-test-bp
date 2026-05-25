import { useState, useEffect, useRef } from 'react';
import '../styles/dashboard.css';
import { useCSVData } from '../hooks/useCSVData';
import { useProfile } from '../hooks/useProfile';
import { useBackendData, buildFilterBody } from '../hooks/useBackendData';
import { useNavActions } from '../context/NavActionsContext';
import { downloadCSV } from '../utils/downloadCSV';
import { filterDataFull } from '../services/api';
import CSVUploader from '../components/dashboard/CSVUploader';
import FilterPanel from '../components/dashboard/FilterPanel';
import DataTable from '../components/dashboard/DataTable';
import SummaryCards from '../components/dashboard/SummaryCards';
import MapView from '../components/dashboard/MapView';
import ChartPanel from '../components/dashboard/ChartPanel';

const TABS = [
  { id: 'graficas', label: 'Gráficas' },
  { id: 'mapa', label: 'Mapa' },
  { id: 'tabla', label: 'Tabla' },
];

/**
 * DashboardPage — main analytics page.
 *
 * TODO: show per-tab loading states while upload/profiling is in progress.
 * TODO: export current filtered view as CSV (client-side Blob download).
 * TODO: export summary cards + charts as PDF (html2pdf or similar).
 * TODO: add authentication guard — redirect to /login when user not authenticated.
 * TODO: use server-side filter (filterServerSide) for large datasets instead of
 *       client-side filtering in useCSVData when row count > threshold.
 */
export default function DashboardPage() {
  const {
    csvData, filteredRows, filters, numericRanges, search, dateRange,
    setFilters, setNumericRanges, setSearch, setDateRange, loadCSV, clearData,
  } = useCSVData();

  const {
    profile, catalogs, backendAvailable, uploadLoading, uploadError,
    initBackend, uploadFile, clearSession, sessionId,
  } = useProfile();

  // ── Backend-driven chart + map data, re-fetched on every filter change ──
  const {
    chartData,
    mapData,
    kpiData,
    loading: backendLoading,
  } = useBackendData({ sessionId, filters, numericRanges, search, dateRange });

  const [activeTab, setActiveTab] = useState('graficas');
  const { setNavActions } = useNavActions();

  // Server-side table data — fetched on demand when the Table tab is active
  const [tableRows, setTableRows] = useState([]);
  const [tableLoading, setTableLoading] = useState(false);
  const tableTimerRef = useRef(null);

  const [isDownloading, setIsDownloading] = useState(false);

  // Register / update navbar download button whenever csvData or sessionId change
  useEffect(() => {
    if (!csvData) {
      setNavActions(null);
      return;
    }
    async function handleDownload() {
      if (!sessionId || isDownloading) return;
      setIsDownloading(true);
      try {
        const filterBody = buildFilterBody(filters, numericRanges, search, dateRange, 10000);
        const res = await filterDataFull(sessionId, filterBody);
        const rows = res?.data ?? [];
        const baseName = csvData.fileName?.replace(/\.csv$/i, '') ?? 'datos';
        downloadCSV(csvData.headers, rows, `${baseName}_filtrado.csv`);
      } finally {
        setIsDownloading(false);
      }
    }
    const total = kpiData?.total_matching ?? profile?.shape?.[0];
    setNavActions(
      <button
        className="btn btn-ghost btn-xs"
        style={{ marginRight: 'var(--s-3)', fontFamily: 'var(--font-ui)' }}
        title={total != null ? `Descargar ${total.toLocaleString('es-MX')} registros como CSV` : 'Descargar CSV'}
        onClick={handleDownload}
        disabled={isDownloading || !sessionId}
      >
        {isDownloading ? '…' : '↓ Descargar CSV'}
      </button>
    );
    return () => setNavActions(null);
  }, [csvData, sessionId, filters, numericRanges, search, dateRange, kpiData, profile, isDownloading, setNavActions]); // eslint-disable-line react-hooks/exhaustive-deps

  // Fetch table rows from backend when the Table tab is active or filters change
  useEffect(() => {
    if (activeTab !== 'tabla' || !sessionId) return;
    setTableLoading(true);
    clearTimeout(tableTimerRef.current);
    tableTimerRef.current = setTimeout(() => {
      const filterBody = buildFilterBody(filters, numericRanges, search, dateRange, 2000);
      filterDataFull(sessionId, filterBody)
        .then((res) => { setTableRows(res?.data ?? []); setTableLoading(false); })
        .catch(() => setTableLoading(false));
    }, 400);
    return () => clearTimeout(tableTimerRef.current);
  }, [activeTab, sessionId, filters, numericRanges, search, dateRange]); // eslint-disable-line react-hooks/exhaustive-deps

  // Check backend health on mount
  useEffect(() => {
    initBackend();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleData(data) {
    loadCSV(data);
    // Send the raw File to the backend for server-side profiling
    if (data.file) {
      await uploadFile(data.file);
    }
  }

  async function handleClear() {
    clearData();
    await clearSession();
  }

  if (!csvData) {
    return (
      <div style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', padding: 'var(--s-9)' }}>
        <div style={{ marginBottom: 'var(--s-6)', textAlign: 'center' }}>
          <h2 style={{ marginBottom: 'var(--s-3)', fontFamily: 'var(--font-display)', color: 'var(--fg)' }}>
            Carga un archivo CSV para comenzar
          </h2>
          <p style={{ color: 'var(--fg-2)', fontSize: 'var(--fs-sm)', fontFamily: 'var(--font-ui)' }}>
            Los datos se procesan en el navegador. Nada se sube a ningún servidor.
          </p>
        </div>
        {uploadLoading
          ? <div style={{ padding: 'var(--s-6)', color: 'var(--fg-2)', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-sm)' }}>⏳ Subiendo y perfilando datos…</div>
          : <CSVUploader onData={handleData} />
        }

        {uploadError && (
          <p style={{ marginTop: 'var(--s-3)', color: 'var(--danger)', fontSize: 'var(--fs-xs)', fontFamily: 'var(--font-ui)' }}>
            ⚠ Error al perfilar: {uploadError} — los datos siguen disponibles en modo local.
          </p>
        )}
        {!uploadLoading && !uploadError && (
          <p style={{ marginTop: 'var(--s-5)', fontSize: 'var(--fs-xs)', fontFamily: 'var(--font-ui)',
            color: backendAvailable ? 'var(--success)' : 'var(--fg-3)' }}>
            {backendAvailable
              ? '✓ Backend conectado — se activará perfilado automático al cargar un archivo'
              : '○ Backend no disponible — modo local activo'}
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="dashboard-layout">
      {/* ── Sidebar ─────────────────────────────────────── */}
      <aside className="dashboard-sidebar">
        {/* Info fija — siempre visible */}
        <div className="dashboard-sidebar-header">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <span style={{ fontSize: 'var(--fs-sm)', fontWeight: 600, color: 'var(--fg)', fontFamily: 'var(--font-ui)' }}>
                {csvData.fileName}
              </span>
              <p style={{ fontSize: 'var(--fs-xs)', color: 'var(--fg-3)', fontFamily: 'var(--font-ui)', marginTop: 2 }}>
                {csvData.rows?.length != null
                  ? csvData.rows.length.toLocaleString('es-MX')
                  : (profile?.shape?.[0] ?? 0).toLocaleString('es-MX')
                } registros · {csvData.headers.length} columnas
              </p>
            </div>
            <button className="btn btn-ghost btn-xs" onClick={handleClear} title="Cargar otro archivo">✕</button>
          </div>

          {/* Backend status */}
          <div style={{ fontSize: 'var(--fs-xs)', fontFamily: 'var(--font-ui)', color: uploadLoading ? 'var(--fg-2)' : backendAvailable ? 'var(--success)' : 'var(--fg-3)' }}>
            {uploadLoading
              ? '⏳ Perfilando datos…'
              : backendAvailable
                ? profile ? `✓ Perfil listo · sesión ${profile.session_id.slice(0, 8)}` : '✓ Backend conectado'
                : '○ Modo sin conexión'
            }
          </div>
        </div>

        {/* Área de filtros scrollable */}
        <div className="dashboard-sidebar-filters">
          <FilterPanel
            headers={csvData.headers}
            rows={csvData.rows}
            filteredRows={filteredRows}
            filters={filters}
            onFilterChange={setFilters}
            numericRanges={numericRanges}
            onRangeChange={setNumericRanges}
            search={search}
            onSearchChange={setSearch}
            profile={profile}
            catalogs={catalogs}
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
          />
        </div>
      </aside>

      {/* ── Main content ──────────────────────────────────── */}
      <section className="dashboard-main">
        {/* KPI summary (always visible) */}
        <SummaryCards rows={filteredRows} totalCount={profile?.shape?.[0] ?? csvData.rows?.length ?? 0} kpiData={kpiData} />

        {/* Tab bar */}
        <div className="tab-bar" role="tablist">
          {TABS.map((tab) => (
            <button
              key={tab.id}
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`tab-btn${activeTab === tab.id ? ' active' : ''}`}
              onClick={() => setActiveTab(tab.id)}
            >
              {tab.label}
              {tab.id === 'tabla' && kpiData?.total_matching != null && kpiData.total_matching !== (profile?.shape?.[0] ?? kpiData.total_matching) && (
                <span style={{ marginLeft: 6, background: 'var(--blue-p)', color: '#fff', borderRadius: 'var(--r-pill)', padding: '1px 6px', fontSize: 10, fontWeight: 700 }}>
                  {kpiData.total_matching.toLocaleString('es-MX')}
                </span>
              )}
            </button>
          ))}
        </div>

        {/* Tab panels */}
        <div className="tab-panel" style={{ flex: 1, minHeight: 0, overflow: activeTab === 'mapa' ? 'hidden' : 'auto' }}>
          {activeTab === 'graficas' && (
            <div style={{ padding: 'var(--s-5) 0' }}>
              <ChartPanel data={chartData} rows={filteredRows} catalogs={catalogs} loading={backendLoading} />
            </div>
          )}
          {activeTab === 'mapa' && (
            <div style={{ height: '100%', display: 'flex', flexDirection: 'column' }}>
              <MapView mapData={mapData} rows={filteredRows} catalogs={catalogs} loading={backendLoading} />
            </div>
          )}
          
          {activeTab === 'tabla' && (
            <DataTable
              headers={csvData.headers}
              rows={tableRows}
              loading={tableLoading}
            />
          )}
        </div>
      </section>
    </div>
  );
}
