import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { readingEntries, renderReadingSection } from 'crypto-lab-hidden-bit/experiments';

import { READING_DATA } from './reading';

describe('Export Grade Further reading data', () => {
  it('pins the five reviewed library records and verified identifiers', () => {
    expect(Object.values(READING_DATA.papers).map((paper) => paper.library)).toEqual([
      'CL21534',
      'CL11485',
      'CL232',
      'EP2014-0932',
      'EP2009-0317',
    ]);
    expect(Object.values(READING_DATA.papers).map((paper) => 'doi' in paper ? paper.doi : null)).toEqual([
      null,
      '10.6028/NIST.FIPS.197-upd1',
      null,
      null,
      '10.1007/978-3-642-10366-7_1',
    ]);
  });

  it('names only real exhibit ids and renders papers in pinned first-use order', () => {
    const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
    const ids = Object.keys(READING_DATA.exhibits);
    for (const id of ids.filter((id) => id !== 'challenge')) {
      expect(html).toContain(`id="pane-${id}"`);
    }
    expect(html).toContain('id="challenge"');
    expect(readingEntries(READING_DATA).map(({ paper }) => paper.library)).toEqual([
      'CL21534',
      'CL11485',
      'CL232',
      'EP2014-0932',
      'EP2009-0317',
    ]);
  });

  it('keeps decimal DOI text in links, not card-note prose', () => {
    const markup = renderReadingSection(READING_DATA);
    expect(markup).toContain('doi:10.6028/NIST.FIPS.197-upd1');
    expect(markup).toContain('doi:10.1007/978-3-642-10366-7_1');
    for (const notes of Object.values(READING_DATA.exhibits)) {
      for (const note of notes) expect(note.why).not.toMatch(/\d+\.\d+/);
    }
  });
});
