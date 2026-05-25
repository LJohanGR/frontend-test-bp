/**
 * Serializes an array of row objects to a CSV string and triggers a browser download.
 *
 * @param {string[]} headers  - Column names (used as CSV header row and row key lookup)
 * @param {object[]} rows     - Data rows; each object keyed by header name
 * @param {string}   filename - Downloaded file name (default: "datos.csv")
 */
export function downloadCSV(headers, rows, filename = 'datos.csv') {
  const escape = (v) => {
    const s = v == null ? '' : String(v);
    // Wrap in quotes if the value contains commas, double-quotes, or newlines
    return s.includes(',') || s.includes('"') || s.includes('\n')
      ? `"${s.replace(/"/g, '""')}"`
      : s;
  };

  const lines = [
    headers.map(escape).join(','),
    ...rows.map((r) => headers.map((h) => escape(r[h])).join(',')),
  ];

  const blob = new Blob([lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);

  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  anchor.style.display = 'none';
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
