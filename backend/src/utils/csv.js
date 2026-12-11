const FORMULA_TRIGGER_RE = /^[=+\-@\t\r]/;

/**
 * Neutralizes potential spreadsheet formula injection (CSV DDE / Excel payloads)
 * and formats the value according to RFC 4180.
 */
function sanitizeCsvCell(value) {
  if (value === null || value === undefined) return '""';

  let str;
  if (value instanceof Date) {
    str = Number.isNaN(value.getTime()) ? '' : value.toISOString();
  } else if (Array.isArray(value)) {
    str = value.join('; ');
  } else if (typeof value === 'object') {
    str = JSON.stringify(value);
  } else {
    str = String(value);
  }

  // Replace CRLF/newlines cleanly so multi-line text never breaks CSV rows unexpectedly
  const normalized = str.replace(/\r\n/g, ' ').replace(/[\r\n]/g, ' ');
  const neutralized = FORMULA_TRIGGER_RE.test(normalized.trimStart())
    ? `'${normalized}`
    : normalized;

  const escaped = neutralized.replace(/"/g, '""');
  return `"${escaped}"`;
}

function formatCsvRow(values) {
  return `${values.map(sanitizeCsvCell).join(',')}\r\n`;
}

function makeSafeCsvFilename(resource) {
  const clean = String(resource || 'report')
    .toLowerCase()
    .replace(/[^a-z0-9_-]/g, '-');
  const stamp = new Date().toISOString().slice(0, 10);
  return `claimback-${clean}-${stamp}.csv`;
}

module.exports = {
  sanitizeCsvCell,
  formatCsvRow,
  makeSafeCsvFilename,
};
