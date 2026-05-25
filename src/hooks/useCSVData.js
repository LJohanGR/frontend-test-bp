import { useState } from 'react';

/**
 * Manages CSV data state: raw data + active filters + search term + date range.
 * All row-level filtering is delegated to the backend — filteredRows is a passthrough.
 */
export function useCSVData() {
  const [csvData, setCSVData] = useState(null); // { headers, rows: null|[], fileName }
  const [filters, setFilters] = useState({});
  const [numericRanges, setNumericRanges] = useState({}); // { col: { min?, max? } }
  const [search, setSearch] = useState('');
  const [dateRange, setDateRange] = useState({ from: '', to: '' });

  // All filtering is handled server-side. When rows are present (e.g., local fallback),
  // return them as-is; otherwise return empty array.
  const filteredRows = csvData?.rows ?? [];

  function loadCSV(data) {
    setCSVData(data);
    setFilters({});
    setNumericRanges({});
    setSearch('');
    setDateRange({ from: '', to: '' });
  }

  function clearData() {
    setCSVData(null);
    setFilters({});
    setNumericRanges({});
    setSearch('');
    setDateRange({ from: '', to: '' });
  }

  return {
    csvData,
    filteredRows,
    filters,
    numericRanges,
    search,
    dateRange,
    setFilters,
    setNumericRanges,
    setSearch,
    setDateRange,
    loadCSV,
    clearData,
  };
}

