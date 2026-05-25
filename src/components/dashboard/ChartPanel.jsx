import { useMemo } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ScatterChart, Scatter, Cell, Legend, LineChart, Line,
} from 'recharts';

// BlackPrint brand palette
const BP_COLORS = ['#0875E3', '#FE2B7C', '#52BCF5', '#FF6F61', '#8AA0CA', '#8ACAC4', '#C0CA33', '#0CA036'];

const AMENITY_MAP = [
  { key: 'elevador',             label: 'Elevador' },
  { key: 'vigilancia',           label: 'Vigilancia' },
  { key: 'agua_potable',         label: 'Agua Potable' },
  { key: 'suministro_electrico', label: 'Suministro Eléc.' },
  { key: 'transporte_urbano',    label: 'Transporte Urbano' },
];

function formatMXN(val) {
  const n = Number(val);
  if (isNaN(n)) return '—';
  if (n >= 1_000_000) return `$${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `$${(n / 1_000).toFixed(0)}k`;
  return `$${n.toFixed(0)}`;
}

function avg(arr) {
  if (!arr.length) return 0;
  return arr.reduce((a, b) => a + b, 0) / arr.length;
}

function groupBy(rows, key) {
  const map = {};
  rows.forEach((r) => {
    const k = r[key] ?? 'N/D';
    if (!map[k]) map[k] = [];
    map[k].push(r);
  });
  return map;
}

function truncateLabel(str, max = 12) {
  if (!str || str.length <= max) return str;
  return str.slice(0, max) + '…';
}

const CHART_STYLE = {
  background: 'var(--surface)',
  border: '1px solid var(--border)',
  borderRadius: 'var(--r-lg)',
  padding: '20px 16px 12px',
  boxShadow: 'var(--shadow-1)',
};

const AXIS_STYLE = { fontFamily: 'var(--font-ui)', fontSize: 11, fill: 'var(--fg-2)' };
const TOOLTIP_STYLE = { fontFamily: 'var(--font-ui)', fontSize: 12, borderRadius: 8, border: '1px solid var(--border)' };

/**
 * ChartPanel — Four analytical charts for the appraisal dataset.
 *
 * Props:
 *   data     — ChartsResponse from backend (pre-aggregated). When present, all
 *              useMemo computations are skipped and backend data is used directly.
 *   rows     — Raw filtered rows (client fallback when data is null/undefined).
 *   catalogs — Code→label lookup tables.
 *   loading  — Whether backend data is still in flight.
 *
 * TODO: add histogram for VALOR CONCLUIDO distribution.
 * TODO: add time-series chart of avalúos por FECHA AVALUO (monthly).
 * TODO: add drill-down: click a bar to filter the dataset.
 * TODO: make chart field selectors configurable (user picks X/Y axes).
 */
export default function ChartPanel({ data, rows = [], catalogs, loading }) {
  const translate = (field, code) => catalogs?.[field]?.[String(code)] ?? String(code);

  // ── 1. Count by SIGLAS (institution) ─────────────────────────────────
  // Backend shape: { name, count, avg_valor } → map avg_valor → avgValor for recharts
  const byInstitution = useMemo(() => {
    if (data?.by_institution) {
      return data.by_institution.map((d) => ({ name: d.name, count: d.count, avgValor: d.avg_valor }));
    }
    const groups = groupBy(rows, 'SIGLAS');
    return Object.entries(groups)
      .map(([sigla, items]) => ({ name: sigla, count: items.length, avgValor: Math.round(avg(items.map((r) => Number(r['VALOR CONCLUIDO'])).filter(Boolean))) }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 12);
  }, [data, rows]);

  // ── 2. Avg VALOR CONCLUIDO by CLASE ──────────────────────────────────
  // Backend shape: { code, label, avg_valor, count }
  const byClase = useMemo(() => {
    if (data?.by_clase) {
      return data.by_clase.map((d) => ({
        name: truncateLabel(d.label || translate('CLASE', d.code), 16),
        avgValor: d.avg_valor,
        count: d.count,
      }));
    }
    const groups = groupBy(rows, 'CLASE');
    return Object.entries(groups)
      .map(([clase, items]) => ({
        name: truncateLabel(translate('CLASE', clase), 16),
        avgValor: Math.round(avg(items.map((r) => Number(r['VALOR CONCLUIDO'])).filter(Boolean))),
        count: items.length,
      }))
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [data, rows, catalogs]);

  // ── 3. Avg $/m² SV by GRUPO ──────────────────────────────────────────
  // Backend shape: { code, label, avg_m2, count }
  const byGrupo = useMemo(() => {
    if (data?.by_grupo) {
      return data.by_grupo.map((d) => ({
        name: d.label || translate('GRUPO', d.code),
        avgM2: d.avg_m2,
        count: d.count,
      }));
    }
    const groups = groupBy(rows, 'GRUPO');
    return Object.entries(groups).map(([grupo, items]) => ({
      name: translate('GRUPO', grupo),
      avgM2: Math.round(avg(items.map((r) => Number(r['$M2 SV'])).filter(Boolean))),
      count: items.length,
    }));
  }, [data, rows, catalogs]);

  // ── 4. SUP CONSTRUIDA vs VALOR CONCLUIDO scatter ─────────────────────
  // Backend shape: { x, y, clase }
  const scatter = useMemo(() => {
    if (data?.scatter) return data.scatter;
    return rows
      .map((r) => ({
        x: Number(r['SUP CONSTRUIDA']),
        y: Number(r['VALOR CONCLUIDO']),
        clase: String(r['CLASE'] ?? ''),
      }))
      .filter((p) => !isNaN(p.x) && !isNaN(p.y) && p.x > 0 && p.y > 0)
      .slice(0, 500); // performance guard
  }, [data, rows]);

  const claseSet = useMemo(() => [...new Set(scatter.map((p) => p.clase))].sort(), [scatter]);

  // ── 5. Temporal evolution (FECHA AVALUO → avg VALOR CONCLUIDO) ───────────
  // Backend shape: { periodo, count, avg_valor, total_valor }
  const temporal = useMemo(() => {
    if (data?.temporal) return data.temporal;
    const map = {};
    rows.forEach((r) => {
      const raw = r['FECHA AVALUO'];
      if (!raw) return;
      const period = String(raw).slice(0, 7); // YYYY-MM
      if (!map[period]) map[period] = { count: 0, sum: 0 };
      map[period].count += 1;
      const v = Number(r['VALOR CONCLUIDO']);
      if (!isNaN(v) && v > 0) map[period].sum += v;
    });
    return Object.entries(map)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([periodo, { count, sum }]) => ({
        periodo,
        count,
        avg_valor: count ? Math.round(sum / count) : 0,
        total_valor: sum,
      }));
  }, [data, rows]);

  // ── 6. Antigüedad vs Valor scatter ───────────────────────────────────────
  // Backend shape: { edad_meses, valor_concluido, precio_m2, conservacion }
  const antiguedadScatter = useMemo(() => {
    if (data?.antiguedad_scatter) return data.antiguedad_scatter;
    return rows
      .map((r) => ({
        edad_meses: Number(r['EDAD MESES']),
        valor_concluido: Number(r['VALOR CONCLUIDO']),
        precio_m2: Number(r['$M2 SV']),
        conservacion: String(r['CONSERVACION'] ?? r['ID CONSERVACION'] ?? ''),
      }))
      .filter((p) => !isNaN(p.edad_meses) && !isNaN(p.valor_concluido) && p.edad_meses >= 0 && p.valor_concluido > 0)
      .slice(0, 500);
  }, [data, rows]);

  const conservacionSet = useMemo(
    () => [...new Set(antiguedadScatter.map((p) => p.conservacion))].filter(Boolean).sort(),
    [antiguedadScatter],
  );


  const isEmpty = !data && !rows.length;
  if (isEmpty) return null;

  if (loading && !data) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 200, color: 'var(--fg-3)', fontFamily: 'var(--font-ui)', fontSize: 'var(--fs-sm)' }}>
        Calculando gráficas…
      </div>
    );
  }

  return (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: 'var(--s-5)', padding: 'var(--s-5) 0' }}>

      {/* Chart 1 — Count by institution */}
      <div style={CHART_STYLE}>
        <p style={{ fontFamily: 'var(--font-ui)', fontWeight: 600, fontSize: 13, color: 'var(--fg)', marginBottom: 12 }}>Avalúos por Institución</p>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={byInstitution} margin={{ top: 0, right: 8, left: 0, bottom: 24 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="name" tick={AXIS_STYLE} angle={-35} textAnchor="end" interval={0} />
            <YAxis tick={AXIS_STYLE} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [v, 'Registros']} />
            <Bar dataKey="count" radius={[4, 4, 0, 0]}>
              {byInstitution.map((_, i) => <Cell key={i} fill={BP_COLORS[i % BP_COLORS.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Chart 2 — Avg Valor Concluido by CLASE */}
      <div style={CHART_STYLE}>
        <p style={{ fontFamily: 'var(--font-ui)', fontWeight: 600, fontSize: 13, color: 'var(--fg)', marginBottom: 12 }}>Valor Promedio por Clase</p>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={byClase} margin={{ top: 0, right: 8, left: 16, bottom: 24 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="name" tick={AXIS_STYLE} angle={-25} textAnchor="end" interval={0} />
            <YAxis tick={AXIS_STYLE} tickFormatter={formatMXN} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [formatMXN(v), 'Valor Prom.']} />
            <Bar dataKey="avgValor" radius={[4, 4, 0, 0]}>
              {byClase.map((_, i) => <Cell key={i} fill={BP_COLORS[(i + 2) % BP_COLORS.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Chart 3 — Avg $/m² SV by GRUPO */}
      <div style={CHART_STYLE}>
        <p style={{ fontFamily: 'var(--font-ui)', fontWeight: 600, fontSize: 13, color: 'var(--fg)', marginBottom: 12 }}>Promedio $/m² por Grupo</p>
        <ResponsiveContainer width="100%" height={220}>
          <BarChart data={byGrupo} margin={{ top: 0, right: 8, left: 16, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="name" tick={AXIS_STYLE} />
            <YAxis tick={AXIS_STYLE} tickFormatter={formatMXN} />
            <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [formatMXN(v), '$/m² SV prom.']} />
            <Bar dataKey="avgM2" radius={[4, 4, 0, 0]}>
              {byGrupo.map((_, i) => <Cell key={i} fill={BP_COLORS[(i + 4) % BP_COLORS.length]} />)}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Chart 4 — SUP CONSTRUIDA vs VALOR CONCLUIDO scatter */}
      <div style={CHART_STYLE}>
        <p style={{ fontFamily: 'var(--font-ui)', fontWeight: 600, fontSize: 13, color: 'var(--fg)', marginBottom: 12 }}>Superficie Construida vs Valor Concluido</p>
        <ResponsiveContainer width="100%" height={220}>
          <ScatterChart margin={{ top: 0, right: 8, left: 16, bottom: 8 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
            <XAxis dataKey="x" type="number" name="Sup. Construida" unit=" m²" tick={AXIS_STYLE} />
            <YAxis dataKey="y" type="number" name="Valor Concluido" tickFormatter={formatMXN} tick={AXIS_STYLE} />
            <Tooltip
              contentStyle={TOOLTIP_STYLE}
              formatter={(v, name) => name === 'Valor Concluido' ? [formatMXN(v)] : [`${v} m²`]}
            />
            <Legend wrapperStyle={{ fontFamily: 'var(--font-ui)', fontSize: 11 }} />
            {claseSet.map((clase, i) => (
              <Scatter
                key={clase}
                name={`Clase ${clase}`}
                data={scatter.filter((p) => p.clase === clase)}
                fill={BP_COLORS[i % BP_COLORS.length]}
                opacity={0.75}
              />
            ))}
          </ScatterChart>
        </ResponsiveContainer>
      </div>

      {/* Chart 5 — Temporal evolution */}
      {temporal.length > 0 && (
        <div style={{ ...CHART_STYLE, gridColumn: 'span 2' }}>
          <p style={{ fontFamily: 'var(--font-ui)', fontWeight: 600, fontSize: 13, color: 'var(--fg)', marginBottom: 12 }}>Evolución Temporal — Valor Promedio Concluido</p>
          <ResponsiveContainer width="100%" height={220}>
            <LineChart data={temporal} margin={{ top: 4, right: 16, left: 16, bottom: 28 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="periodo" tick={AXIS_STYLE} angle={-35} textAnchor="end" interval="preserveStartEnd" />
              <YAxis tick={AXIS_STYLE} tickFormatter={formatMXN} />
              <Tooltip contentStyle={TOOLTIP_STYLE} formatter={(v) => [formatMXN(v), 'Valor Prom.']} />
              <Line type="monotone" dataKey="avg_valor" stroke="#0875E3" strokeWidth={2} dot={temporal.length < 40} activeDot={{ r: 4 }} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      )}

      {/* Chart 6 — Antigüedad vs Valor (colored by conservación) */}
      {antiguedadScatter.length > 0 && (
        <div style={CHART_STYLE}>
          <p style={{ fontFamily: 'var(--font-ui)', fontWeight: 600, fontSize: 13, color: 'var(--fg)', marginBottom: 12 }}>Antigüedad vs Valor Concluido</p>
          <ResponsiveContainer width="100%" height={220}>
            <ScatterChart margin={{ top: 0, right: 8, left: 16, bottom: 8 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" />
              <XAxis dataKey="edad_meses" type="number" name="Edad (meses)" unit=" m" tick={AXIS_STYLE} />
              <YAxis dataKey="valor_concluido" type="number" name="Valor Concluido" tickFormatter={formatMXN} tick={AXIS_STYLE} />
              <Tooltip
                contentStyle={TOOLTIP_STYLE}
                formatter={(v, name) => name === 'Valor Concluido' ? [formatMXN(v), name] : [`${v} meses`, name]}
              />
              <Legend wrapperStyle={{ fontFamily: 'var(--font-ui)', fontSize: 11 }} />
              {conservacionSet.map((cons, i) => (
                <Scatter
                  key={cons}
                  name={cons || 'Sin dato'}
                  data={antiguedadScatter.filter((p) => p.conservacion === cons)}
                  fill={BP_COLORS[i % BP_COLORS.length]}
                  opacity={0.75}
                />
              ))}
            </ScatterChart>
          </ResponsiveContainer>
        </div>
      )}

    </div>
  );
}
