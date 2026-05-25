import { useMemo } from 'react';
import { formatCompact, formatCurrencyCompact } from '../../utils/formatNumber';

const NUM_FULL = new Intl.NumberFormat('es-MX', { maximumFractionDigits: 0 });

function numAvg(rows, col) {
  const vals = rows.map((r) => Number(r[col])).filter((n) => !isNaN(n) && n > 0);
  if (!vals.length) return null;
  return vals.reduce((a, b) => a + b, 0) / vals.length;
}

function uniqueCount(rows, col) {
  return new Set(rows.map((r) => r[col]).filter(Boolean)).size;
}

/**
 * SummaryCards — appraisal-specific KPI cards.
 *
 * When `kpiData` (KPIsResponse from backend) is present, backend values are
 * used for the five server-computed metrics. Local computation from `rows`
 * acts as fallback (offline / before first backend response).
 */
export default function SummaryCards({ rows, totalCount, kpiData }) {
  const stats = useMemo(() => {
    if (!rows.length && !kpiData) return [];

    // ── Values: prefer backend, fall back to local computation ────────────
    const count         = kpiData?.total_matching ?? rows.length;
    const avgValor      = kpiData?.avg_valor_concluido ?? numAvg(rows, 'VALOR CONCLUIDO');
    const avgM2SV       = kpiData?.avg_precio_m2       ?? numAvg(rows, '$M2 SV');
    const avgSupConst   = kpiData?.avg_sup_construida  ?? numAvg(rows, 'SUP CONSTRUIDA');
    const totalPortafolio = kpiData?.total_valor_portafolio ?? null;
    const avgEdad       = kpiData?.avg_edad_anios      ?? null;

    // ── Local-only values (not in KPIsResponse) ────────────────────────────
    const avgTerrenoM2  = numAvg(rows, 'VALOR TERRENO M2');
    const entidades     = uniqueCount(rows, 'ID ENTIDAD');
    const instituciones = uniqueCount(rows, 'SIGLAS');

    return [
      {
        label: 'Registros',
        value: formatCompact(count),
        sub: totalCount && count !== totalCount ? `de ${formatCompact(totalCount)} totales` : null,
        accent: false,
      },
      { label: 'Valor Promedio Concluido', value: formatCurrencyCompact(avgValor), sub: 'MXN', accent: true },
      { label: 'Promedio $/m² SV',         value: formatCurrencyCompact(avgM2SV),   sub: 'por m²', accent: false },
      { label: 'Sup. Construida Prom.',     value: avgSupConst != null ? `${formatCompact(Math.round(avgSupConst))} m²` : '—', sub: null, accent: false },
      ...(totalPortafolio != null ? [{ label: 'Total Portafolio', value: formatCurrencyCompact(totalPortafolio), sub: 'suma VALOR CONCLUIDO', accent: false }] : [
        { label: 'Terreno $/m²', value: formatCurrencyCompact(avgTerrenoM2), sub: 'valor prom. terreno', accent: false },
      ]),
      ...(avgEdad != null ? [{ label: 'Edad Promedio', value: `${avgEdad.toFixed(1)} años`, sub: 'antigüedad prom.', accent: false }] : [
        { label: 'Entidades', value: NUM_FULL.format(entidades), sub: 'estados únicos', accent: false },
      ]),
      { label: 'Instituciones', value: NUM_FULL.format(instituciones), sub: 'instituciones activas', accent: false },
    ];
  }, [rows, totalCount, kpiData]);

  if (!stats.length) return null;

  return (
    <div className="summary-cards">
      {stats.map((s) => (
        <div key={s.label} className={`summary-card${s.accent ? ' summary-card--accent' : ''}`}>
          <span className="summary-card__label">{s.label}</span>
          <span className="summary-card__value">{s.value}</span>
          {s.sub && <span className="summary-card__sub">{s.sub}</span>}
        </div>
      ))}
    </div>
  );
}
