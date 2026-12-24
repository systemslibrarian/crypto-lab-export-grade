import {
  withReadingNotes,
  type ReadingData,
  type ReadingPaper,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';
import readingList from './reading.json';

/** One record of src/reading.json, the page's Further reading list. That list is
 * written into index.html and README.md by scripts/reading-sync.mjs
 * (npm run reading:write). For the five entries checked on 13 December 2026,
 * relevant sections were read from the Master Catalog copies before the notes
 * were written. The three checked on 24 December 2026 rest on their OpenAlex
 * records and on this lab's own attack table. */
export interface ReadingRecord {
  readonly label: string;
  readonly citation: string;
  /** Null for a source without a DOI, which then has `officialSource`. */
  readonly doi: string | null;
  readonly officialSource?: string;
  readonly linkLabel?: string;
  readonly noDoiReason?: string;
  readonly catalogId: string;
  readonly checkedUtc: string;
  readonly note: string;
}

export const READING_LIST: readonly ReadingRecord[] = readingList;

/** The one Further reading entry the Challenge card also cites, by catalog id. */
const TETRA = 'CL21534';

function paperFromList(catalogId: string, short: string): ReadingPaper {
  const record = READING_LIST.find((entry) => entry.catalogId === catalogId);
  if (!record) throw new Error(`The Challenge cites ${catalogId}, which is not in src/reading.json.`);
  return {
    ...(record.doi === null ? { url: record.officialSource } : { doi: record.doi }),
    cite: record.citation.replace(/\.$/, ''),
    short,
    library: record.catalogId,
    checkedUtc: record.checkedUtc,
  };
}

/** The card's own sentence. It also closes that entry's note in src/reading.json. */
export const EXHIBIT_NOTES = {
  challenge: [
    { paper: TETRA, why: 'The paper describes how TEA1 turns the 80-bit key into a 32-bit register. This Challenge recovers that register from known keystream; it does not recover the 80-bit key.' },
  ],
} as const;

const CARD_READING: ReadingData = {
  papers: { [TETRA]: paperFromList(TETRA, 'Meijer, Bokslag and Wetzels (2023)') },
  exhibits: EXHIBIT_NOTES,
  labels: {},
};

export function withReading(id: keyof typeof EXHIBIT_NOTES, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(CARD_READING, id, card);
}
