import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { normalizeInput, parseBatch, parseIdentifier } from './parseIdentifier.ts';

const OPTS = { currentYear: 2026 };

describe('normalizeInput', () => {
  it('trims whitespace, strips surrounding quotes, and uppercases', () => {
    assert.equal(normalizeInput('"  u62013mh2023ptc411571  "'), 'U62013MH2023PTC411571');
  });

  it('strips surrounding quotes and trailing comma from CSV-style lines', () => {
    assert.equal(normalizeInput('"U17299CT2020PTC010517",'), 'U17299CT2020PTC010517');
  });
});

describe('parseIdentifier — valid CINs & normalization', () => {
  it('accepts quoted, padded, lowercase CIN: "  u62013mh2023ptc411571  "', () => {
    const res = parseIdentifier('"  u62013mh2023ptc411571  "', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'valid');
    assert.equal(res.normalized, 'U62013MH2023PTC411571');
    assert.equal(res.errors.length, 0);
    assert.equal(res.warnings.length, 0);
    assert.equal(res.fields.listingStatus?.info?.label, 'Unlisted');
    assert.equal(res.fields.nicCode?.raw, '62013');
    assert.equal(res.fields.stateRoc?.info?.name, 'Maharashtra');
    assert.equal(res.fields.incorporationYear?.value, 2023);
    assert.equal(res.fields.companyType?.info?.code, 'PTC');
    assert.equal(res.fields.registrationNumber?.raw, '411571');
  });

  it('accepts Chhattisgarh CT code with quoted trailing comma', () => {
    const res = parseIdentifier('"U17299CT2020PTC010517",', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'valid');
    assert.equal(res.normalized, 'U17299CT2020PTC010517');
    assert.equal(res.fields.stateRoc?.info?.name, 'Chhattisgarh');
    assert.equal(res.warnings.length, 0);
  });

  it('accepts 2026 ROC code UW (ROC Uttar Pradesh-II, Noida) with notification note', () => {
    const res = parseIdentifier('U62011UW2026PTC200001', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'valid');
    assert.equal(res.fields.stateRoc?.info?.code, 'UW');
    assert.equal(res.fields.stateRoc?.info?.status, 'new-2026');
    assert.equal(res.warnings.length, 0);
    assert.ok(res.notes.some((note) => note.includes('S.O. 4850(E)')));
  });

  it('warns if a new 2026 ROC code is paired with a pre-2026 incorporation year', () => {
    const res = parseIdentifier('U62011UW2024PTC200001', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'valid_with_warnings');
    assert.ok(res.warnings.some((w) => w.code === 'NEW_ROC_CODE_BEFORE_EFFECTIVE_DATE'));
  });

  it('hints CT when someone enters CG for Chhattisgarh', () => {
    const res = parseIdentifier('U17299CG2020PTC010517', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'invalid');
    assert.ok(res.errors.some((e) => e.code === 'UNKNOWN_STATE_ROC_CODE' && e.message.includes('CT')));
  });

  it('includes careful wording note for FLC', () => {
    const res = parseIdentifier('U26999WB2020FLC241728', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'valid');
    assert.ok(res.notes.some((n) => n.includes('inconsistently') && n.includes('MCA master data')));
  });
});

describe('parseIdentifier — LLPIN & FCRN', () => {
  it('normalizes hyphen-less LLPIN AAA1234 to AAA-1234', () => {
    const res = parseIdentifier('AAA1234', OPTS);
    assert.equal(res.kind, 'LLPIN');
    assert.equal(res.status, 'valid');
    assert.equal(res.normalized, 'AAA-1234');
    assert.equal(res.fields.letters, 'AAA');
    assert.equal(res.fields.digits, '1234');
    assert.equal(res.fields.hadHyphen, false);
    assert.ok(res.notes.some((n) => n.includes('AAA-1234')));
  });

  it('accepts hyphenated LLPIN as-is', () => {
    const res = parseIdentifier('AAA-1234', OPTS);
    assert.equal(res.kind, 'LLPIN');
    assert.equal(res.status, 'valid');
    assert.equal(res.normalized, 'AAA-1234');
    assert.equal(res.fields.hadHyphen, true);
  });

  it('rejects all-zero LLPIN numeric sequence AAA-0000', () => {
    const res = parseIdentifier('AAA-0000', OPTS);
    assert.equal(res.kind, 'LLPIN');
    assert.equal(res.status, 'invalid');
    assert.ok(res.errors.some((e) => e.code === 'INVALID_LLPIN_SEQUENCE'));
  });

  it('recognizes F01304 as an FCRN rather than failing as unknown', () => {
    const res = parseIdentifier('F01304', OPTS);
    assert.equal(res.kind, 'FCRN');
    assert.equal(res.status, 'recognized_other');
    assert.equal(res.normalized, 'F01304');
    assert.equal(res.fields.prefix, 'F');
    assert.equal(res.fields.digits, '01304');
    assert.ok(res.notes.some((n) => n.includes('Foreign Company Registration Number')));
  });
});

describe('parseIdentifier — invalid & warning CIN edge cases', () => {
  it('rejects invalid listing status R in R17110MH1973PLC019786', () => {
    const res = parseIdentifier('R17110MH1973PLC019786', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'invalid');
    assert.deepEqual(
      res.errors.map((e) => e.code),
      ['INVALID_LISTING_STATUS'],
    );
    assert.equal(res.errors[0].position, '1');
  });

  it('warns on Listed + PTC mismatch in L17110MH1973PTC019786', () => {
    const res = parseIdentifier('L17110MH1973PTC019786', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'valid_with_warnings');
    assert.equal(res.errors.length, 0);
    assert.deepEqual(
      res.warnings.map((w) => w.code),
      ['LISTED_PRIVATE_COMPANY_MISMATCH'],
    );
  });

  it('rejects unknown state/ROC code XX in U62013XX2023PTC411571', () => {
    const res = parseIdentifier('U62013XX2023PTC411571', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'invalid');
    assert.deepEqual(
      res.errors.map((e) => e.code),
      ['UNKNOWN_STATE_ROC_CODE'],
    );
    assert.equal(res.errors[0].position, '7-8');
  });

  it('rejects future incorporation year 2031 in U62013MH2031PTC411571', () => {
    const res = parseIdentifier('U62013MH2031PTC411571', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'invalid');
    assert.deepEqual(
      res.errors.map((e) => e.code),
      ['FUTURE_YEAR'],
    );
    assert.equal(res.errors[0].position, '9-12');
  });

  it('rejects unknown company type XYZ in U62013MH2023XYZ411571', () => {
    const res = parseIdentifier('U62013MH2023XYZ411571', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'invalid');
    assert.deepEqual(
      res.errors.map((e) => e.code),
      ['UNKNOWN_COMPANY_TYPE'],
    );
    assert.equal(res.errors[0].position, '13-15');
  });

  it('rejects all-zero registration sequence in U62013MH2023PTC000000', () => {
    const res = parseIdentifier('U62013MH2023PTC000000', OPTS);
    assert.equal(res.kind, 'CIN');
    assert.equal(res.status, 'invalid');
    assert.deepEqual(
      res.errors.map((e) => e.code),
      ['INVALID_REGISTRATION_NUMBER'],
    );
    assert.equal(res.errors[0].position, '16-21');
  });

  it('rejects 20-char and 22-char CINs with INVALID_CIN_LENGTH', () => {
    const shortRes = parseIdentifier('U62013MH2023PTC41157', OPTS); // 20 chars
    assert.equal(shortRes.kind, 'CIN');
    assert.equal(shortRes.status, 'invalid');
    assert.equal(shortRes.errors[0].code, 'INVALID_CIN_LENGTH');
    assert.ok(shortRes.errors[0].message.includes('20'));

    const longRes = parseIdentifier('U62013MH2023PTC4115719', OPTS); // 22 chars
    assert.equal(longRes.kind, 'CIN');
    assert.equal(longRes.status, 'invalid');
    assert.equal(longRes.errors[0].code, 'INVALID_CIN_LENGTH');
    assert.ok(longRes.errors[0].message.includes('22'));
  });
});

describe('parseBatch — mixed quotes, commas, and case-insensitive deduplication', () => {
  it('parses quoted comma-terminated and bare lines together', () => {
    const input = ['"U17299CT2020PTC010517",', 'U62011UW2026PTC200001'].join('\n');
    const batch = parseBatch(input, OPTS);

    assert.equal(batch.summary.totalNonEmpty, 2);
    assert.equal(batch.summary.uniqueCount, 2);
    assert.equal(batch.summary.duplicateCount, 0);
    assert.equal(batch.summary.validCount, 2);
    assert.deepEqual(
      batch.results.map((r) => r.normalized),
      ['U17299CT2020PTC010517', 'U62011UW2026PTC200001'],
    );
  });

  it('deduplicates mixed uppercase/lowercase lines and hyphenated vs unhyphenated LLPINs', () => {
    const input = [
      '  u62013mh2023ptc411571  ',
      'U62013MH2023PTC411571',
      '"u62013mh2023ptc411571",',
      'aaa1234',
      'AAA-1234',
      'F01304',
    ].join('\n');

    const batch = parseBatch(input, OPTS);

    assert.equal(batch.summary.totalNonEmpty, 6);
    assert.equal(batch.summary.uniqueCount, 3);
    assert.equal(batch.summary.duplicateCount, 3);
    assert.equal(batch.summary.validCount, 2);
    assert.equal(batch.summary.otherCount, 1);

    assert.equal(batch.duplicates.length, 2);

    const cinDup = batch.duplicates.find((d) => d.normalized === 'U62013MH2023PTC411571');
    assert.ok(cinDup);
    assert.equal(cinDup.firstLine, 1);
    assert.deepEqual(cinDup.duplicateLines, [2, 3]);

    const llpinDup = batch.duplicates.find((d) => d.normalized === 'AAA-1234');
    assert.ok(llpinDup);
    assert.equal(llpinDup.firstLine, 4);
    assert.deepEqual(llpinDup.duplicateLines, [5]);
  });
});
