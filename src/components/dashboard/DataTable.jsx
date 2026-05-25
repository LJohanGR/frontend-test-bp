import { useState, useMemo } from 'react';

const PAGE_SIZE = 20;

export default function DataTable({ headers, rows }) {
  const [sortCol, setSortCol] = useState(null);
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);

  function toggleSort(col) {
    if (sortCol === col) setSortAsc((a) => !a);
    else { setSortCol(col); setSortAsc(true); }
    setPage(1);
  }

  const sorted = useMemo(() => {
    if (!sortCol) return rows;
    return [...rows].sort((a, b) => {
      const va = a[sortCol] ?? '';
      const vb = b[sortCol] ?? '';
      const na = Number(va), nb = Number(vb);
      const cmp = !isNaN(na) && !isNaN(nb) ? na - nb : va.localeCompare(vb);
      return sortAsc ? cmp : -cmp;
    });
  }, [rows, sortCol, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sorted.length / PAGE_SIZE));
  const visible = sorted.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);

  return (
    <div className="data-table-wrapper">
      <div className="data-table-header">
        <h3>Data</h3>
        <span className="data-table-meta">{rows.length.toLocaleString()} rows · {headers.length} columns</span>
      </div>
      <div className="data-table-scroll">
        <table>
          <thead>
            <tr>
              {headers.map((h) => (
                <th
                  key={h}
                  className={sortCol === h ? 'sorted' : ''}
                  onClick={() => toggleSort(h)}
                  title={`Sort by ${h}`}
                >
                  {h}
                  <span className="sort-icon">{sortCol === h ? (sortAsc ? ' ↑' : ' ↓') : ' ↕'}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visible.map((row, i) => (
              <tr key={i}>
                {headers.map((h) => (
                  <td key={h} title={row[h]}>{row[h]}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {totalPages > 1 && (
        <div className="pagination">
          <span>Page {page} of {totalPages}</span>
          <button className="btn btn-ghost btn-sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1}>‹ Prev</button>
          <button className="btn btn-ghost btn-sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page === totalPages}>Next ›</button>
        </div>
      )}
    </div>
  );
}
