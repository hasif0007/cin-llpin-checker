import type { BatchItem, DuplicateEntry } from './parseIdentifier.ts';

function csvCell(value: string | number | undefined): string {
  const str = value === undefined ? '' : String(value);
  // Neutralize spreadsheet formula prefixes on untrusted pasted strings?
  // Keep identifiers/messages exact, and quote per RFC 4180.
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildResultsCsv(items: BatchItem[]): string {
  const header = [
    'Line',
    'Normalized ID',
    'Raw Input',
    'Kind',
    'Status',
    'Listing',
    'NIC Code',
    'State/ROC Code',
    'State/ROC Name',
    'Incorporation Year',
    'Company Type Code',
    'Company Type',
    'Registration No.',
    'Occurrences',
    'Errors',
    'Warnings',
    'Notes',
  ];

  const rows = items.map((item) => {
    const res = item.result;
    const errors = res.errors.map((e) => e.message).join(' | ');
    const warnings = res.warnings.map((w) => w.message).join(' | ');
    const notes = res.notes.join(' | ');

    if (res.kind === 'CIN') {
      return [
        item.lineNumber,
        res.normalized,
        item.raw.trim(),
        res.kind,
        res.status,
        res.fields.listingStatus?.info?.label ?? res.fields.listingStatus?.raw ?? '',
        res.fields.nicCode?.raw ?? '',
        res.fields.stateRoc?.raw ?? '',
        res.fields.stateRoc?.info?.name ?? '',
        res.fields.incorporationYear?.raw ?? '',
        res.fields.companyType?.raw ?? '',
        res.fields.companyType?.info?.label ?? '',
        res.fields.registrationNumber?.raw ?? '',
        item.occurrences,
        errors,
        warnings,
        notes,
      ]
        .map(csvCell)
        .join(',');
    }

    return [
      item.lineNumber,
      res.normalized,
      item.raw.trim(),
      res.kind,
      res.status,
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      '',
      item.occurrences,
      errors,
      warnings,
      notes,
    ]
      .map(csvCell)
      .join(',');
  });

  return [header.map(csvCell).join(','), ...rows].join('\r\n');
}

export function buildDuplicatesCsv(duplicates: DuplicateEntry[]): string {
  const header = [
    'Normalized ID',
    'First Line',
    'Duplicate Lines',
    'Total Occurrences',
    'Raw Variants',
  ];

  const rows = duplicates.map((dup) => {
    const uniqueRaw = Array.from(new Set(dup.rawValues.map((v) => v.trim()))).join(' | ');
    return [
      dup.normalized,
      dup.firstLine,
      dup.duplicateLines.join('; '),
      1 + dup.duplicateLines.length,
      uniqueRaw,
    ]
      .map(csvCell)
      .join(',');
  });

  return [header.map(csvCell).join(','), ...rows].join('\r\n');
}

export function buildInvalidLinesText(items: BatchItem[]): string {
  return items
    .filter((item) => item.result.status === 'invalid')
    .map((item) => item.raw.trim())
    .join('\n');
}

export function triggerCsvDownload(filename: string, csvContent: string): void {
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
