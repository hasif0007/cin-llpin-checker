import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { parseBatch } from './parseIdentifier.ts';
import {
  buildDuplicatesCsv,
  buildInvalidLinesText,
  buildResultsCsv,
} from './exportResults.ts';

const OPTS = { currentYear: 2026 };

describe('exportResults helpers', () => {
  it('builds valid RFC-4180 CSV with quoted values containing commas or quotes', () => {
    const batch = parseBatch(
      ['"U17299CT2020PTC010517",', 'U62013XX2023PTC411571', 'L17110MH1973PTC019786'].join('\n'),
      OPTS,
    );

    const csv = buildResultsCsv(batch.results);
    const lines = csv.split('\r\n');

    assert.equal(lines.length, 4); // header + 3 rows
    assert.ok(lines[0].startsWith('Line,Normalized ID,Raw Input,Kind,Status'));
    // Quoted raw input `"U17299CT2020PTC010517"` (trailing comma already split by tokenizer)
    // should be RFC-4180 escaped.
    assert.ok(lines[1].includes('"""U17299CT2020PTC010517"""'));
    assert.ok(lines[2].includes('Unknown MCA state/ROC code'));
    // Warning message contains commas and must be wrapped in quotes.
    assert.ok(lines[3].includes('"Listed (""L"") with PTC'));
  });

  it('copies only invalid lines preserving trimmed original input', () => {
    const batch = parseBatch(
      [
        'U62013MH2023PTC411571',
        'R17110MH1973PLC019786',
        'L17110MH1973PTC019786',
        '  U62013XX2023PTC411571  ',
        'F01304',
      ].join('\n'),
      OPTS,
    );

    const invalidText = buildInvalidLinesText(batch.results);
    assert.equal(invalidText, 'R17110MH1973PLC019786\nU62013XX2023PTC411571');
  });

  it('builds duplicates CSV cleanly', () => {
    const batch = parseBatch(['u62013mh2023ptc411571', 'U62013MH2023PTC411571', 'aaa1234', 'AAA-1234'].join('\n'), OPTS);
    const csv = buildDuplicatesCsv(batch.duplicates);
    const lines = csv.split('\r\n');

    assert.equal(lines.length, 3);
    assert.ok(lines[1].startsWith('U62013MH2023PTC411571,1,2,2,'));
    assert.ok(lines[2].startsWith('AAA-1234,3,4,2,'));
  });

  it('handles 2,500 lines quickly in parseBatch without errors', () => {
    const lines: string[] = [];
    for (let i = 1; i <= 2500; i += 1) {
      const seq = String(i).padStart(6, '0');
      lines.push(i % 10 === 0 ? `U62013XX2023PTC${seq}` : `U62013MH2023PTC${seq}`);
    }
    const start = Date.now();
    const batch = parseBatch(lines.join('\n'), OPTS);
    const elapsedMs = Date.now() - start;

    assert.equal(batch.summary.uniqueCount, 2500);
    assert.equal(batch.summary.invalidCount, 250);
    assert.equal(batch.summary.validCount, 2250);
    assert.ok(elapsedMs < 1000, `Expected <1000ms for 2,500 lines, got ${elapsedMs}ms`);
  });
});
