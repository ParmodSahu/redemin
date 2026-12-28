/** Builds a CSV file. Cells that a spreadsheet would run as a formula are prefixed with an apostrophe. */
export function toCsv(columns: string[], rows: unknown[][]) {
  const cell = (value: unknown) => {
    let s = value === null || value === undefined ? '' : value instanceof Date ? value.toISOString() : String(value);
    if (typeof value === 'string' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
  };
  return '\uFEFF' + [columns, ...rows].map((r) => r.map(cell).join(',')).join('\r\n');
}
