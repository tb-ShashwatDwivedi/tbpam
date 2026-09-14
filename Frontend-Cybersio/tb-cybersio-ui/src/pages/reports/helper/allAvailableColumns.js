import { genrateHeaderCells } from './genrateHeaderCell';
import { mapping } from './mapping';

// Generate all available columns from the SIEM OpenSearch mapping
const allAvailableColumns = genrateHeaderCells(mapping, 'default');

export const allColumns = allAvailableColumns.map((col) => ({
  key: col.field,
  header: col.headerName,
  flex: 1,
  renderCell: col.renderCell,
}));

/** Total fields flattened from the mapping — used on catalog cards + modal meta. */
export const TOTAL_MAPPING_FIELDS = allColumns.length;
