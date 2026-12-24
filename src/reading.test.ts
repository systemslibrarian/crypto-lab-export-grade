import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { EXHIBIT_NOTES, READING_LIST, withReading } from './reading';

/** The exhibit names the list uses, with the element id of each one's tab panel. */
const EXHIBIT_IDS: Readonly<Record<string, string>> = {
  'The Cipher': 'pane-cipher',
  'The Reduction': 'pane-reduction',
  'The Break': 'pane-break',
  'The Wall': 'pane-wall',
  'Paper vs Practice': 'pane-paper',
  Challenge: 'challenge',
};

const page = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
const section = page.slice(
  page.indexOf('<!-- BEGIN GENERATED FURTHER READING -->'),
  page.indexOf('<!-- END GENERATED FURTHER READING -->'),
);

describe('Export Grade Further reading data', () => {
  it('pins the eight reviewed library records, verified identifiers and check dates', () => {
    expect(READING_LIST.map((record) => record.catalogId)).toEqual([
      'CL21534',
      'CM024',
      'CL11485',
      'CL232',
      'EP2014-0932',
      'EP2009-0317',
      'CL35494',
      'CL4260',
    ]);
    expect(READING_LIST.map((record) => record.doi)).toEqual([
      null,
      '10.46586/tosc.v2025.i1.309-327',
      '10.6028/NIST.FIPS.197-upd1',
      null,
      null,
      '10.1007/978-3-642-10366-7_1',
      '10.1007/978-3-642-03356-8_14',
      '10.1007/978-3-031-22301-3_1',
    ]);
    expect(READING_LIST.map((record) => record.checkedUtc)).toEqual([
      '2026-12-13',
      '2026-12-24',
      '2026-12-13',
      '2026-12-13',
      '2026-12-13',
      '2026-12-13',
      '2026-12-24',
      '2026-12-24',
    ]);
  });

  it('names only real exhibits and renders the papers in the pinned first-use order', () => {
    const named = new Set<string>();
    for (const record of READING_LIST) {
      for (const label of record.label.split(', ')) {
        named.add(label);
        expect(Object.keys(EXHIBIT_IDS)).toContain(label);
        expect(page).toContain(`id="${EXHIBIT_IDS[label]}"`);
        expect(record.note).toContain(`${label}: `);
      }
    }
    expect([...named]).toEqual(['The Cipher', 'The Reduction', 'The Break', 'Challenge', 'The Wall', 'Paper vs Practice']);
    expect(Array.from(section.matchAll(/<li>.*?<a href="([^"]+)"/g), (match) => match[1])).toEqual([
      'https://www.usenix.org/conference/usenixsecurity23/presentation/meijer',
      'https://doi.org/10.46586/tosc.v2025.i1.309-327',
      'https://doi.org/10.6028/NIST.FIPS.197-upd1',
      'https://eprint.iacr.org/2011/449',
      'https://eprint.iacr.org/2014/932',
      'https://doi.org/10.1007/978-3-642-10366-7_1',
      'https://doi.org/10.1007/978-3-642-03356-8_14',
      'https://doi.org/10.1007/978-3-031-22301-3_1',
    ]);
  });

  it('keeps decimal DOI text in links, not in the notes', () => {
    expect(section).toContain('>doi:10.6028/NIST.FIPS.197-upd1</a>');
    expect(section).toContain('>doi:10.1007/978-3-642-10366-7_1</a>');
    expect(section).toContain('>doi:10.46586/tosc.v2025.i1.309-327</a>');
    expect(section).toContain('>doi:10.1007/978-3-642-03356-8_14</a>');
    expect(section).toContain('>doi:10.1007/978-3-031-22301-3_1</a>');
    for (const record of READING_LIST) expect(record.note).not.toMatch(/\d+\.\d+/);
    for (const { paper, why } of EXHIBIT_NOTES.challenge) {
      expect(why).not.toMatch(/\d+\.\d+/);
      expect(READING_LIST.find((record) => record.catalogId === paper)?.note.endsWith(`Challenge: ${why}`)).toBe(true);
    }

    // The Challenge card shows the same citation and link as before, taken from the list.
    const card = withReading('challenge', { construction: 'c', game: 'g', budget: 'b', predict: 'p' });
    expect(card.notes).toEqual([
      'Read: Carlo Meijer, Wouter Bokslag and Jos Wetzels, “All cops are broadcasting: TETRA under scrutiny,” 32nd USENIX Security Symposium, 2023, pp. 7463–7479. The paper describes how TEA1 turns the 80-bit key into a 32-bit register. This Challenge recovers that register from known keystream; it does not recover the 80-bit key.',
    ]);
    expect(card.links).toEqual([
      {
        href: 'https://www.usenix.org/conference/usenixsecurity23/presentation/meijer',
        label: 'Meijer, Bokslag and Wetzels (2023), official source (no DOI)',
      },
    ]);
  });
});
