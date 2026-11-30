/**
 * Reading CSV and TSV files for the grid (0.58.0). RFC 4180 quoting: a field in double quotes may
 * hold the delimiter, line breaks and "" for a quote. Line ends may be \r\n, \n or \r.
 */

export type Delimiter = ',' | ';' | '\t' | '|';

export interface ParsedTable {
  rows: string[][];
  delimiter: Delimiter;
  /** The widest row's number of fields. */
  columns: number;
  /** More rows than `maxRows`: only the first were read. */
  truncated: boolean;
}

const CANDIDATES: Delimiter[] = [',', ';', '\t', '|'];

/** The delimiter a file uses: a tab for .tsv, else the candidate that splits the first lines most evenly. */
export function detectDelimiter(text: string, fileName = ''): Delimiter {
  if (/\.tsv$/i.test(fileName)) return '\t';
  const sample = text.slice(0, 64 * 1024);
  let best: Delimiter = ',';
  let bestScore = 0;
  for (const d of CANDIDATES) {
    const counts = parseRows(sample, d, 20).rows.slice(0, 20).map(r => r.length - 1).filter(n => n >= 0);
    if (!counts.length) continue;
    const first = counts[0];
    if (first === 0) continue;
    const same = counts.filter(n => n === first).length / counts.length;
    const score = first * same * same;
    if (score > bestScore) { best = d; bestScore = score; }
  }
  return best;
}

function parseRows(text: string, delimiter: string, maxRows: number): { rows: string[][]; truncated: boolean } {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let quoted = false;
  let i = text.charCodeAt(0) === 0xfeff ? 1 : 0;
  const n = text.length;
  const endRow = () => {
    row.push(field);
    field = '';
    rows.push(row);
    row = [];
  };
  while (i < n) {
    const c = text[i];
    if (quoted) {
      if (c === '"') {
        if (text[i + 1] === '"') { field += '"'; i += 2; continue; }
        quoted = false;
        i++;
        continue;
      }
      field += c;
      i++;
      continue;
    }
    if (c === '"' && field === '') { quoted = true; i++; continue; }
    if (c === delimiter) { row.push(field); field = ''; i++; continue; }
    if (c === '\r' || c === '\n') {
      endRow();
      i += c === '\r' && text[i + 1] === '\n' ? 2 : 1;
      if (rows.length >= maxRows) return { rows, truncated: i < n };
      continue;
    }
    field += c;
    i++;
  }
  // The last line, unless the file ended with a line break.
  if (field !== '' || row.length) endRow();
  return { rows, truncated: false };
}

/** Splits a CSV or TSV file into rows of fields, reading at most `maxRows` rows. */
export function parseCsv(text: string, { fileName = '', delimiter, maxRows = 200_000 }: { fileName?: string; delimiter?: Delimiter; maxRows?: number } = {}): ParsedTable {
  const d = delimiter ?? detectDelimiter(text, fileName);
  const { rows, truncated } = parseRows(text, d, maxRows);
  const columns = rows.reduce((m, r) => Math.max(m, r.length), 0);
  return { rows, delimiter: d, columns, truncated };
}

/** A spreadsheet's column letter: 0 is A, 25 is Z, 26 is AA. */
export function columnLetter(index: number): string {
  let s = '';
  for (let n = index + 1; n > 0; n = Math.floor((n - 1) / 26)) s = String.fromCharCode(65 + ((n - 1) % 26)) + s;
  return s;
}

const NUMBER = /^[-+]?[$€£¥]?(\d{1,3}(,\d{3})+|\d+)?(\.\d+)?([eE][-+]?\d+)?%?$/;

/** The number a cell shows (1,234.5, $12, 40%), or NaN when it isn't one. */
export function cellNumber(value: string): number {
  const v = value.trim();
  if (!v || !/\d/.test(v) || !NUMBER.test(v)) return NaN;
  return Number(v.replace(/[$€£¥,%]/g, ''));
}

/** A column of numbers: at least nine in ten of its filled cells are numbers. */
export function isNumberColumn(values: string[]): boolean {
  let filled = 0;
  let numbers = 0;
  for (const v of values) {
    if (!v.trim()) continue;
    filled++;
    if (!Number.isNaN(cellNumber(v))) numbers++;
  }
  return filled > 0 && numbers / filled >= 0.9;
}

export const DELIMITER_NAMES: Record<Delimiter, string> = { ',': 'comma', ';': 'semicolon', '\t': 'tab', '|': 'pipe' };
