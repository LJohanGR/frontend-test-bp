import { useMemo } from "react";

// Columns that are never useful as filters (free text, IDs, etc.)
const SKIP_COLS = new Set([
  "ID AVALUO", "ID UV", "ID VP", "ID CTL", "ID OTORGANTE",
  "CUENTA_PREDIAL", "CLAVE_ENTIDAD_MUNICIPIO", "ID ENT MUN", "__kp_Id_Entidad",
  "VIAS ACCESO", "DESCRIPCION_INSTALACION_ESPECIAL_COMUNES",
  "DESCRIPCION_INSTALACION_ESPECIAL_PRIVATIVAS", "DESCRIPCION_OBRA_COMPLEMENTARIA_COMUN",
  "USO ACTUAL", "Table Names", "Representante Legal", "CONSTRUCTOR",
  "NOMBRE VP", "LINEA 3", "TRANSPORTE_URBANO_DISTANCIA-1",
]);

// Fields whose numeric values represent codes, not actual quantities
const CODE_COLS = new Set([
  "ID ENTIDAD", "ID MUNICIPIO", "CLASE", "TIPO", "CONSERVACION",
  "ID CALIDAD PROYECTO", "ID PROXIMIDAD URBANA", "ID VIGILANCIA",
  "ID VIALIDADES", "ID BANQUETAS", "ID GUARNICIONES", "MATERIAL VIALIDADES",
  "ID SUMINISTRO TELEFONO", "ID TRANSPORTE URBANO", "ID SUMINISTRO ELECTRICO",
  "ID ALUMBRADO", "ID RECOLECCION AGUAS", "ID AGUA POTABLE", "ID EQUIPAMIENTO",
  "ELEVADOR", "ID SE�ALIZACION", "PROPOSITO", "CLASE INMUEBLES ZONA", "NIVEL",
]);

// Priority filter columns (shown first when no profile available)
const PRIORITY_FILTERS = [
  "GRUPO", "SIGLAS", "CLASE", "CONSERVACION", "ID ENTIDAD", "A�O",
  "TIPO", "RECAMARAS", "NIVELES", "STATUS",
];

// Numeric range filters
const NUMERIC_FILTERS = ["VALOR CONCLUIDO", "VALOR TERRENO M2", "$M2 SV", "SUP TERRENO", "SUP CONSTRUIDA"];

/**
 * FilterPanel � sidebar filter controls.
 *
 * When `profile` is provided from the FastAPI backend, it uses:
 *   - profile.suggested_filters  ? which columns to show
 *   - profile.columns[col].value_counts ? category options
 *   - profile.columns[col].min/max ? numeric range bounds
 *
 * When `catalogs` is provided, coded IDs are shown as human-readable labels.
 *
 * Fallback (no backend): auto-detects categorical columns from data and
 * uses PRIORITY_FILTERS list.
 *
 * TODO: add date-range picker for FECHA AVALUO.
 * TODO: add numeric histogram overlay on range sliders (from profile.histogram).
 * TODO: allow saving a named filter set.
 */
// Converts a date value from the backend profile to YYYY-MM-DD format for <input type="date">
function toDateInput(val) {
  if (!val) return '';
  const s = String(val);
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.slice(0, 10);
  // Unix epoch in seconds
  const n = Number(val);
  if (!isNaN(n) && n > 1_000_000_000) return new Date(n * 1000).toISOString().slice(0, 10);
  return '';
}

const DATE_INPUT_STYLE = {
  fontFamily: 'var(--font-ui)',
  fontSize: 'var(--fs-xs)',
  padding: '3px 4px',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-sm)',
  outline: 'none',
  color: 'var(--fg)',
  background: 'transparent',
  width: '100%',
  boxSizing: 'border-box',
};

export default function FilterPanel({
  headers, rows, filteredRows,
  filters, onFilterChange,
  numericRanges, onRangeChange,
  search, onSearchChange,
  profile, catalogs,
  dateRange, onDateRangeChange,
}) {
  const translate = (field, code) => catalogs?.[field]?.[String(code)] ?? String(code);

  // Which categorical columns to show (from profile or fallback heuristic)
  const categoricalCols = useMemo(() => {
    if (profile?.suggested_filters?.length) {
      return profile.suggested_filters.filter((c) => profile.columns[c]?.type === "categorical");
    }
    // fallback: show PRIORITY_FILTERS that exist in headers
    const headerSet = new Set(headers);
    return PRIORITY_FILTERS.filter((c) => headerSet.has(c));
  }, [headers, profile]);

  // Pre-compute date bounds for FECHA AVALUO from backend profile
  const dateBounds = useMemo(() => {
    if (!profile) return { min: '', max: '' };
    // Try filter_groups first (FilterColumnMeta has min/max)
    for (const group of Object.values(profile.filter_groups ?? {})) {
      const col = (group.columns ?? []).find((c) => c.column === 'FECHA AVALUO');
      if (col?.min || col?.max) {
        return { min: toDateInput(col.min), max: toDateInput(col.max) };
      }
    }
    // Fallback: free-form column stats
    const col = profile.columns?.['FECHA AVALUO'];
    if (col) {
      return {
        min: toDateInput(col.min_date ?? col.min),
        max: toDateInput(col.max_date ?? col.max),
      };
    }
    return { min: '', max: '' };
  }, [profile]);

  // Which numeric range filters to show
  const numericCols = useMemo(() => {
    if (profile?.suggested_filters?.length) {
      return profile.suggested_filters.filter((c) => profile.columns[c]?.type === "numeric");
    }
    return NUMERIC_FILTERS.filter((c) => headers.includes(c));
  }, [headers, profile]);

  function getOptions(col) {
    if (profile?.columns[col]?.value_counts) {
      return Object.keys(profile.columns[col].value_counts).sort();
    }
    if (!rows) return [];
    return [...new Set(rows.map((r) => r[col]).filter(Boolean))].sort();
  }

  function getNumericBounds(col) {
    if (profile?.columns[col]) {
      return { min: profile.columns[col].min ?? 0, max: profile.columns[col].max ?? 0 };
    }
    if (!rows) return { min: 0, max: 0 };
    const vals = rows.map((r) => Number(r[col])).filter((n) => !isNaN(n));
    return { min: Math.min(...vals), max: Math.max(...vals) };
  }

  function toggleCat(col, val) {
    const cur = filters[col] ?? [];
    const next = cur.includes(val) ? cur.filter((v) => v !== val) : [...cur, val];
    onFilterChange({ ...filters, [col]: next.length ? next : undefined });
  }

  function setRange(col, which, val) {
    const cur = numericRanges[col] ?? {};
    onRangeChange({ ...numericRanges, [col]: { ...cur, [which]: val === "" ? undefined : Number(val) } });
  }

  const hasActiveFilters =
    search?.trim().length > 0 ||
    !!(dateRange?.from || dateRange?.to) ||
    Object.values(filters).some(Boolean) ||
    Object.values(numericRanges).some((r) => r?.min !== undefined || r?.max !== undefined);

  function clearAllFilters() {
    onFilterChange({});
    onRangeChange({});
    onSearchChange('');
    onDateRangeChange?.({ from: '', to: '' });
  }

  return (
    <div className="filter-panel">
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <span className="filter-panel__title">Filtros</span>
        <button
          className="btn btn-ghost btn-xs"
          onClick={clearAllFilters}
          disabled={!hasActiveFilters}
          style={{ opacity: hasActiveFilters ? 1 : 0.35, cursor: hasActiveFilters ? 'pointer' : 'default' }}
          title="Limpiar todos los filtros"
        >
          Limpiar
        </button>
      </div>

      {/* Date range filter — shown when profile provides bounds or user has set a value */}
      {(dateBounds.min || dateBounds.max || dateRange?.from || dateRange?.to) && (
        <div className="filter-group">
          <span className="filter-group__label">FECHA AVALUO</span>
          <div style={{ display: 'flex', gap: 'var(--s-2)', flexDirection: 'column' }}>
            <input
              type="date"
              value={dateRange?.from ?? ''}
              min={dateBounds.min || undefined}
              max={dateBounds.max || undefined}
              onChange={(e) => onDateRangeChange?.({ ...dateRange, from: e.target.value })}
              style={DATE_INPUT_STYLE}
              title="Fecha inicio"
            />
            <input
              type="date"
              value={dateRange?.to ?? ''}
              min={dateBounds.min || undefined}
              max={dateBounds.max || undefined}
              onChange={(e) => onDateRangeChange?.({ ...dateRange, to: e.target.value })}
              style={DATE_INPUT_STYLE}
              title="Fecha fin"
            />
          </div>
        </div>
      )}

      {/* Categorical filters */}
      {categoricalCols.map((col) => {
        const options = getOptions(col);
        if (!options.length) return null;
        const active = filters[col] ?? [];
        const showCount = profile?.columns[col]?.value_counts;
        return (
          <div key={col} className="filter-group">
            <span className="filter-group__label">{col}</span>
            <div style={{ display: "flex", flexWrap: "wrap", gap: "var(--s-2)" }}>
              {options.map((val) => {
                const label = CODE_COLS.has(col) ? translate(col, val) : val;
                const count = showCount ? profile.columns[col].value_counts[val] : null;
                const isActive = active.includes(val);
                // const isDisabled = !isActive && availableValues[col] && !availableValues[col].has(val);
                const isDisabled = false; // TODO: re-enable disabled state for unavailable options
                return (
                  <button
                    key={val}
                    className={`tag${isActive ? " tag-accent" : " tag-default"}`}
                    onClick={() => !isDisabled && toggleCat(col, val)}
                    disabled={isDisabled}
                    style={{
                      cursor: isDisabled ? "not-allowed" : "pointer",
                      border: isActive ? "none" : undefined,
                      opacity: isDisabled ? 0.35 : 1,
                    }}
                    title={isDisabled ? "Sin resultados con los filtros actuales" : CODE_COLS.has(col) ? `Código: ${val}` : undefined}
                  >
                    {label}
                    {/* {count != null ? ` (${count})` : ""} */}
                  </button>
                );
              })}
            </div>
          </div>
        );
      })}

      {/* Numeric range filters */}
      {numericCols.map((col) => {
        const bounds = getNumericBounds(col);
        const cur = numericRanges[col] ?? {};
        return (
          <div key={col} className="filter-group">
            <span className="filter-group__label">{col}</span>
            <div style={{ display: "flex", gap: "var(--s-3)", alignItems: "center" }}>
              <input
                type="number"
                placeholder={`Min (${bounds.min.toLocaleString("es-MX")})`}
                value={cur.min ?? ""}
                onChange={(e) => setRange(col, "min", e.target.value)}
                style={{ width: 90, minWidth: 0, fontFamily: "var(--font-ui)", fontSize: "var(--fs-xs)", padding: "3px 4px", border: "1px solid var(--border)", borderRadius: "var(--r-sm)", outline: "none", color: "var(--fg)" }}
              />
              <span style={{ color: "var(--fg-3)", fontSize: "var(--fs-xs)" }}>–</span>
              <input
                type="number"
                placeholder={`Max (${bounds.max.toLocaleString("es-MX")})`}
                value={cur.max ?? ""}
                onChange={(e) => setRange(col, "max", e.target.value)}
                style={{ width: 90, minWidth: 0, fontFamily: "var(--font-ui)", fontSize: "var(--fs-xs)", padding: "3px 4px", border: "1px solid var(--border)", borderRadius: "var(--r-sm)", outline: "none", color: "var(--fg)" }}
              />
            </div>
          </div>
        );
      })}


    </div>
  );
}
