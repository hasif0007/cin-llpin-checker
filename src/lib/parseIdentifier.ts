import {
  COMPANY_TYPE_CODES,
  LISTING_STATUS_CODES,
  STATE_ROC_CODES,
  STATE_ROC_CODE_HINTS,
} from '../data/mcaCodes.ts';
import type {
  CompanyTypeCode,
  CompanyTypeInfo,
  ListingStatusCode,
  ListingStatusInfo,
  StateRocInfo,
} from '../data/mcaCodes.ts';

export type IdentifierKind = 'CIN' | 'LLPIN' | 'FCRN' | 'UNKNOWN';
export type ParseStatus = 'valid' | 'valid_with_warnings' | 'invalid' | 'recognized_other';

export interface ValidationIssue {
  field: string;
  position?: string;
  code: string;
  message: string;
}

export interface CinFields {
  listingStatus?: { raw: string; info?: ListingStatusInfo };
  nicCode?: { raw: string };
  stateRoc?: { raw: string; info?: StateRocInfo };
  incorporationYear?: { raw: string; value?: number };
  companyType?: { raw: string; info?: CompanyTypeInfo };
  registrationNumber?: { raw: string };
}

export interface LlpinFields {
  letters: string;
  digits: string;
  hadHyphen: boolean;
}

export interface FcrnFields {
  prefix: 'F';
  digits: string;
}

export interface CinParseResult {
  kind: 'CIN';
  raw: string;
  normalized: string;
  status: 'valid' | 'valid_with_warnings' | 'invalid';
  fields: CinFields;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  notes: string[];
}

export interface LlpinParseResult {
  kind: 'LLPIN';
  raw: string;
  normalized: string;
  status: 'valid' | 'valid_with_warnings' | 'invalid';
  fields: LlpinFields;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  notes: string[];
}

export interface FcrnParseResult {
  kind: 'FCRN';
  raw: string;
  normalized: string;
  status: 'recognized_other';
  fields: FcrnFields;
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  notes: string[];
}

export interface UnknownParseResult {
  kind: 'UNKNOWN';
  raw: string;
  normalized: string;
  status: 'invalid';
  errors: ValidationIssue[];
  warnings: ValidationIssue[];
  notes: string[];
}

export type ParsedResult =
  | CinParseResult
  | LlpinParseResult
  | FcrnParseResult
  | UnknownParseResult;

export interface ParseOptions {
  currentYear?: number;
}

export interface BatchItem {
  lineNumber: number;
  raw: string;
  normalized: string;
  occurrences: number;
  result: ParsedResult;
}

export interface DuplicateEntry {
  normalized: string;
  firstLine: number;
  duplicateLines: number[];
  rawValues: string[];
}

export interface BatchParseResult {
  results: BatchItem[];
  duplicates: DuplicateEntry[];
  summary: {
    totalNonEmpty: number;
    uniqueCount: number;
    duplicateCount: number;
    validCount: number;
    warningCount: number;
    invalidCount: number;
    otherCount: number;
  };
}

const MIN_INCORPORATION_YEAR = 1850;
const LLPIN_REGEX = /^([A-Z]{3})(-?)(\d{4})$/;
const FCRN_REGEX = /^F(\d{5})$/;
const DIGITS_ONLY_REGEX = /^\d+$/;
const LETTERS_ONLY_REGEX = /^[A-Z]+$/;

/**
 * Trim whitespace, strip trailing list punctuation (, or ;) and wrapping quotes,
 * then trim again (for values like `"  u62013mh2023ptc411571  ",`) and uppercase.
 */
export function normalizeInput(raw: string): string {
  let cleaned = raw.trim();

  // Remove trailing commas/semicolons commonly left over from CSV or list pastes.
  cleaned = cleaned.replace(/[,;]+$/, '').trim();

  // Strip surrounding straight or curly quotes, even if whitespace sits inside them.
  if (
    cleaned.length >= 2 &&
    ((cleaned.startsWith('"') && cleaned.endsWith('"')) ||
      (cleaned.startsWith("'") && cleaned.endsWith("'")) ||
      (cleaned.startsWith('\u201C') && cleaned.endsWith('\u201D')) ||
      (cleaned.startsWith('\u2018') && cleaned.endsWith('\u2019')))
  ) {
    cleaned = cleaned.slice(1, -1).trim();
  }

  // Handle a single leftover leading/trailing quote or comma.
  cleaned = cleaned.replace(/^["'\u201C\u2018]+|["'\u201D\u2019,;]+$/g, '').trim();

  return cleaned.toUpperCase();
}

function looksLikeCinLengthError(normalized: string): boolean {
  if (normalized.length === 21 || normalized.length < 18 || normalized.length > 24) {
    return false;
  }
  // Alphanumeric with no internal separators, resembling a CIN with missing/extra chars.
  return /^[A-Z0-9]+$/.test(normalized) && /\d/.test(normalized) && /[A-Z]/.test(normalized);
}

function parseCin(raw: string, normalized: string, currentYear: number): CinParseResult {
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const notes: string[] = [];

  if (normalized.length !== 21) {
    errors.push({
      field: 'length',
      code: 'INVALID_CIN_LENGTH',
      message: `Expected 21 characters for a CIN, got ${normalized.length}.`,
    });
    return {
      kind: 'CIN',
      raw,
      normalized,
      status: 'invalid',
      fields: {},
      errors,
      warnings,
      notes,
    };
  }

  const listingRaw = normalized.slice(0, 1);
  const nicRaw = normalized.slice(1, 6);
  const stateRaw = normalized.slice(6, 8);
  const yearRaw = normalized.slice(8, 12);
  const typeRaw = normalized.slice(12, 15);
  const regRaw = normalized.slice(15, 21);

  const listingInfo = Object.prototype.hasOwnProperty.call(LISTING_STATUS_CODES, listingRaw)
    ? LISTING_STATUS_CODES[listingRaw as ListingStatusCode]
    : undefined;

  if (!listingInfo) {
    errors.push({
      field: 'listingStatus',
      position: '1',
      code: 'INVALID_LISTING_STATUS',
      message: `Position 1 must be "L" (Listed) or "U" (Unlisted), got "${listingRaw}".`,
    });
  }

  if (!/^\d{5}$/.test(nicRaw)) {
    errors.push({
      field: 'nicCode',
      position: '2-6',
      code: 'INVALID_NIC_CODE',
      message: `Positions 2-6 must be a 5-digit NIC code, got "${nicRaw}".`,
    });
  }

  const stateInfo = Object.prototype.hasOwnProperty.call(STATE_ROC_CODES, stateRaw)
    ? STATE_ROC_CODES[stateRaw]
    : undefined;

  if (!LETTERS_ONLY_REGEX.test(stateRaw)) {
    errors.push({
      field: 'stateRoc',
      position: '7-8',
      code: 'INVALID_STATE_ROC_FORMAT',
      message: `Positions 7-8 must be a 2-letter MCA state/ROC code, got "${stateRaw}".`,
    });
  } else if (!stateInfo) {
    const hint = STATE_ROC_CODE_HINTS[stateRaw];
    errors.push({
      field: 'stateRoc',
      position: '7-8',
      code: 'UNKNOWN_STATE_ROC_CODE',
      message: hint
        ? `Unknown MCA state/ROC code "${stateRaw}". ${hint.message}`
        : `Unknown MCA state/ROC code "${stateRaw}".`,
    });
  } else if (stateInfo.note) {
    notes.push(
      stateInfo.notification
        ? `${stateInfo.code} — ${stateInfo.rocLabel ?? stateInfo.name}: ${stateInfo.note} (${stateInfo.notification})`
        : `${stateInfo.code}: ${stateInfo.note}`,
    );
  }

  let yearValue: number | undefined;
  if (!/^\d{4}$/.test(yearRaw)) {
    errors.push({
      field: 'incorporationYear',
      position: '9-12',
      code: 'INVALID_YEAR_FORMAT',
      message: `Positions 9-12 must be a 4-digit year, got "${yearRaw}".`,
    });
  } else {
    yearValue = Number(yearRaw);
    if (yearValue < MIN_INCORPORATION_YEAR) {
      errors.push({
        field: 'incorporationYear',
        position: '9-12',
        code: 'INVALID_YEAR_RANGE',
        message: `Incorporation year ${yearValue} is earlier than expected (minimum ${MIN_INCORPORATION_YEAR}).`,
      });
    } else if (yearValue > currentYear) {
      errors.push({
        field: 'incorporationYear',
        position: '9-12',
        code: 'FUTURE_YEAR',
        message: `Incorporation year ${yearValue} is in the future (current year: ${currentYear}).`,
      });
    }
  }

  if (stateInfo?.status === 'new-2026' && yearValue !== undefined && yearValue < 2026) {
    warnings.push({
      field: 'stateRoc',
      position: '7-8',
      code: 'NEW_ROC_CODE_BEFORE_EFFECTIVE_DATE',
      message: `${stateInfo.code} (${stateInfo.rocLabel ?? stateInfo.name}) took effect on ${stateInfo.effectiveDate}; incorporation year ${yearValue} precedes that date.`,
    });
  }

  const companyTypeInfo = Object.prototype.hasOwnProperty.call(COMPANY_TYPE_CODES, typeRaw)
    ? COMPANY_TYPE_CODES[typeRaw as CompanyTypeCode]
    : undefined;

  if (!companyTypeInfo) {
    errors.push({
      field: 'companyType',
      position: '13-15',
      code: 'UNKNOWN_COMPANY_TYPE',
      message: `Unknown company type code "${typeRaw}" at positions 13-15.`,
    });
  } else if (companyTypeInfo.note) {
    notes.push(`${companyTypeInfo.code}: ${companyTypeInfo.note}`);
  }

  if (!DIGITS_ONLY_REGEX.test(regRaw) || regRaw.length !== 6) {
    errors.push({
      field: 'registrationNumber',
      position: '16-21',
      code: 'INVALID_REGISTRATION_NUMBER_FORMAT',
      message: `Positions 16-21 must be a 6-digit registration number, got "${regRaw}".`,
    });
  } else if (regRaw === '000000') {
    errors.push({
      field: 'registrationNumber',
      position: '16-21',
      code: 'INVALID_REGISTRATION_NUMBER',
      message: 'Registration number cannot be "000000"; RoC sequence numbers start at 000001.',
    });
  }

  if (
    listingInfo?.code === 'L' &&
    (companyTypeInfo?.code === 'PTC' || companyTypeInfo?.code === 'OPC')
  ) {
    warnings.push({
      field: 'listingStatus',
      position: '1 / 13-15',
      code: 'LISTED_PRIVATE_COMPANY_MISMATCH',
      message: `Listed ("L") with ${companyTypeInfo.code} (${companyTypeInfo.label}) is unusual. Equity-listed companies are normally PLC; private companies with privately placed listed debt normally remain "U" under Rule 2A of the Companies (Specification of Definitions Details) Rules. Check for a typo or verify on MCA master data.`,
    });
  }

  const status =
    errors.length > 0 ? 'invalid' : warnings.length > 0 ? 'valid_with_warnings' : 'valid';

  return {
    kind: 'CIN',
    raw,
    normalized,
    status,
    fields: {
      listingStatus: { raw: listingRaw, info: listingInfo },
      nicCode: { raw: nicRaw },
      stateRoc: { raw: stateRaw, info: stateInfo },
      incorporationYear: { raw: yearRaw, value: yearValue },
      companyType: { raw: typeRaw, info: companyTypeInfo },
      registrationNumber: { raw: regRaw },
    },
    errors,
    warnings,
    notes,
  };
}

function parseLlpin(
  raw: string,
  letters: string,
  hadHyphen: boolean,
  digits: string,
): LlpinParseResult {
  const normalized = `${letters}-${digits}`;
  const errors: ValidationIssue[] = [];
  const warnings: ValidationIssue[] = [];
  const notes: string[] = [];

  if (!hadHyphen) {
    notes.push(`Normalized LLPIN by inserting a hyphen: ${normalized}.`);
  }

  if (digits === '0000') {
    errors.push({
      field: 'digits',
      position: '5-8',
      code: 'INVALID_LLPIN_SEQUENCE',
      message: 'LLPIN numeric part cannot be "0000".',
    });
  }

  return {
    kind: 'LLPIN',
    raw,
    normalized,
    status: errors.length > 0 ? 'invalid' : 'valid',
    fields: { letters, digits, hadHyphen },
    errors,
    warnings,
    notes,
  };
}

/**
 * Pure parser for a single Indian CIN or LLPIN (also recognizes FCRN format).
 * Has no DOM or network dependencies.
 */
export function parseIdentifier(raw: string, options: ParseOptions = {}): ParsedResult {
  const currentYear = options.currentYear ?? new Date().getFullYear();
  const normalized = normalizeInput(raw);

  if (!normalized) {
    return {
      kind: 'UNKNOWN',
      raw,
      normalized,
      status: 'invalid',
      errors: [
        {
          field: 'input',
          code: 'EMPTY_INPUT',
          message: 'Enter a 21-character CIN or an LLPIN (e.g. AAA-1234).',
        },
      ],
      warnings: [],
      notes: [],
    };
  }

  if (normalized.length === 21 || looksLikeCinLengthError(normalized)) {
    return parseCin(raw, normalized, currentYear);
  }

  const llpinMatch = LLPIN_REGEX.exec(normalized);
  if (llpinMatch) {
    const [, letters, hyphen, digits] = llpinMatch;
    return parseLlpin(raw, letters, hyphen === '-', digits);
  }

  const fcrnMatch = FCRN_REGEX.exec(normalized);
  if (fcrnMatch) {
    return {
      kind: 'FCRN',
      raw,
      normalized,
      status: 'recognized_other',
      fields: { prefix: 'F', digits: fcrnMatch[1] },
      errors: [],
      warnings: [],
      notes: [
        'Recognized as a Foreign Company Registration Number (FCRN: "F" + 5 digits, allotted via Form FC-1 under Section 380 of the Companies Act, 2013), not a CIN or LLPIN.',
      ],
    };
  }

  return {
    kind: 'UNKNOWN',
    raw,
    normalized,
    status: 'invalid',
    errors: [
      {
        field: 'format',
        code: 'UNRECOGNIZED_FORMAT',
        message: `Unrecognized format (${normalized.length} chars). Expected a 21-character CIN or an LLPIN like AAA-1234.`,
      },
    ],
    warnings: [],
    notes: [],
  };
}

/**
 * Splits a multi-line (or comma-separated) paste into individual tokens,
 * preserving 1-based line numbers for reporting duplicates and errors.
 */
function tokenizeBatchInput(input: string): Array<{ lineNumber: number; raw: string }> {
  const tokens: Array<{ lineNumber: number; raw: string }> = [];
  const lines = input.split(/\r?\n/);

  lines.forEach((line, index) => {
    const lineNumber = index + 1;
    const trimmed = line.trim();
    if (!trimmed) return;

    // Split on commas outside quotes (handles CSV rows like `"A", "B",`).
    const parts = trimmed.split(/,(?=(?:[^"]*"[^"]*")*[^"]*$)/);
    for (const part of parts) {
      if (part.trim()) {
        tokens.push({ lineNumber, raw: part });
      }
    }
  });

  return tokens;
}

/**
 * Parse multiple CINs/LLPINs from pasted text and deduplicate by canonical
 * normalized identifier (case-insensitive, quotes/commas stripped, LLPIN hyphenated).
 */
export function parseBatch(input: string, options: ParseOptions = {}): BatchParseResult {
  const tokens = tokenizeBatchInput(input);
  const byNormalized = new Map<string, BatchItem>();
  const duplicateMap = new Map<string, DuplicateEntry>();

  let totalNonEmpty = 0;

  for (const token of tokens) {
    const parsed = parseIdentifier(token.raw, options);
    if (!parsed.normalized) continue;

    totalNonEmpty += 1;
    const key = parsed.normalized;
    const existing = byNormalized.get(key);

    if (!existing) {
      byNormalized.set(key, {
        lineNumber: token.lineNumber,
        raw: token.raw,
        normalized: key,
        occurrences: 1,
        result: parsed,
      });
      continue;
    }

    existing.occurrences += 1;
    const dup = duplicateMap.get(key);
    if (dup) {
      dup.duplicateLines.push(token.lineNumber);
      dup.rawValues.push(token.raw);
    } else {
      duplicateMap.set(key, {
        normalized: key,
        firstLine: existing.lineNumber,
        duplicateLines: [token.lineNumber],
        rawValues: [existing.raw, token.raw],
      });
    }
  }

  const results = Array.from(byNormalized.values());
  const duplicates = Array.from(duplicateMap.values());

  let validCount = 0;
  let warningCount = 0;
  let invalidCount = 0;
  let otherCount = 0;

  for (const item of results) {
    switch (item.result.status) {
      case 'valid':
        validCount += 1;
        break;
      case 'valid_with_warnings':
        warningCount += 1;
        break;
      case 'invalid':
        invalidCount += 1;
        break;
      case 'recognized_other':
        otherCount += 1;
        break;
    }
  }

  return {
    results,
    duplicates,
    summary: {
      totalNonEmpty,
      uniqueCount: results.length,
      duplicateCount: totalNonEmpty - results.length,
      validCount,
      warningCount,
      invalidCount,
      otherCount,
    },
  };
}
