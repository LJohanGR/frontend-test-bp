import { useRef, useState } from 'react';

export default function CSVUploader({ onData }) {
  const inputRef = useRef(null);
  const [dragOver, setDragOver] = useState(false);
  const [error, setError] = useState(null);

  function processFile(file) {
    setError(null);
    if (!file) return;
    if (!file.name.endsWith('.csv')) {
      setError('Please upload a valid .csv file.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (e) => {
      const text = e.target.result;
      const firstNewline = text.indexOf('\n');
      const firstLine = firstNewline >= 0 ? text.slice(0, firstNewline) : text;
      const headers = firstLine.split(',').map((h) => h.trim().replace(/^"|"$/g, ''));
      if (!headers.length || !headers[0]) {
        setError('No se pudieron leer los encabezados del CSV.');
        return;
      }
      // Row parsing is deferred entirely to the backend — only headers are extracted locally.
      onData({ headers, rows: null, fileName: file.name, file });
    };
    reader.onerror = () => setError('Failed to read the file.');
    // Read only the first 2 KB — enough for the header row even with wide schemas
    reader.readAsText(file.slice(0, 2048));
  }

  function handleDrop(e) {
    e.preventDefault();
    setDragOver(false);
    processFile(e.dataTransfer.files[0]);
  }

  return (
    <div className="csv-uploader">
      <div
        className={`csv-drop-zone${dragOver ? ' drag-over' : ''}`}
        onClick={() => inputRef.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
        onDragLeave={() => setDragOver(false)}
        onDrop={handleDrop}
        role="button"
        tabIndex={0}
        onKeyDown={(e) => e.key === 'Enter' && inputRef.current?.click()}
        aria-label="Upload CSV file"
      >
        <svg className="csv-drop-zone__icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.5} strokeLinecap="round" strokeLinejoin="round">
          <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
          <polyline points="17 8 12 3 7 8" />
          <line x1="12" y1="3" x2="12" y2="15" />
        </svg>
        <p className="csv-drop-zone__title">Drop your CSV here</p>
        <p className="csv-drop-zone__sub">or click to browse files</p>
        <span className="csv-drop-zone__hint">.csv — max 50 MB</span>
      </div>

      <input
        ref={inputRef}
        type="file"
        accept=".csv"
        style={{ display: 'none' }}
        onChange={(e) => processFile(e.target.files[0])}
      />

      {error && (
        <p style={{ color: 'var(--danger)', fontSize: 'var(--fs-sm)', fontFamily: 'var(--font-ui)' }}>
          {error}
        </p>
      )}
    </div>
  );
}
