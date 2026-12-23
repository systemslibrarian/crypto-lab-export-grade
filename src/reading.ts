import {
  renderReadingSection,
  withReadingNotes,
  type ReadingData,
  type StudentExerciseCard,
} from 'crypto-lab-hidden-bit/experiments';

/** Relevant sections were read from the Master Catalog copies before these
 * notes were written. Metadata was verified on 13 December 2026. */
export const READING_DATA = {
  papers: {
    tetra: {
      url: 'https://www.usenix.org/conference/usenixsecurity23/presentation/meijer',
      cite: 'Carlo Meijer, Wouter Bokslag and Jos Wetzels, “All cops are broadcasting: TETRA under scrutiny,” 32nd USENIX Security Symposium, 2023, pp. 7463–7479',
      short: 'Meijer, Bokslag and Wetzels (2023)',
      library: 'CL21534',
      checkedUtc: '2026-12-13',
    },
    aes: {
      doi: '10.6028/NIST.FIPS.197-upd1',
      cite: 'National Institute of Standards and Technology (US), “Advanced Encryption Standard (AES),” Federal Information Processing Standards Publication 197-upd1, 2023',
      short: 'NIST FIPS 197-upd1 (2023)',
      library: 'CL11485',
      checkedUtc: '2026-12-13',
    },
    biclique: {
      url: 'https://eprint.iacr.org/2011/449',
      cite: 'Andrey Bogdanov, Dmitry Khovratovich and Christian Rechberger, “Biclique Cryptanalysis of the Full AES,” IACR Cryptology ePrint Archive, Report 2011/449, 2011',
      short: 'Bogdanov, Khovratovich and Rechberger (2011)',
      library: 'CL232',
      checkedUtc: '2026-12-13',
    },
    minimal: {
      url: 'https://eprint.iacr.org/2014/932',
      cite: 'Andrey Bogdanov, Donghoon Chang, Mohona Ghosh and Somitra Kumar Sanadhya, “Bicliques with Minimal Data and Time Complexity for AES,” IACR Cryptology ePrint Archive, Report 2014/932, 2014',
      short: 'Bogdanov et al. (2014)',
      library: 'EP2014-0932',
      checkedUtc: '2026-12-13',
    },
    related: {
      doi: '10.1007/978-3-642-10366-7_1',
      cite: 'Alex Biryukov and Dmitry Khovratovich, “Related-Key Cryptanalysis of the Full AES-192 and AES-256,” Advances in Cryptology — ASIACRYPT 2009, Lecture Notes in Computer Science, 2009, pp. 1–18',
      short: 'Biryukov and Khovratovich (2009)',
      library: 'EP2009-0317',
      checkedUtc: '2026-12-13',
    },
  },
  exhibits: {
    cipher: [
      { paper: 'tetra', why: 'The TEA1 reverse engineering and cipher description ground the real generator used by this exhibit.' },
    ],
    reduction: [
      { paper: 'tetra', why: 'The TEA1 analysis identifies the eighty-bit input’s reduction to a thirty-two-bit internal key register.' },
    ],
    break: [
      { paper: 'tetra', why: 'The practical attack discussion explains how known keystream validates candidates after the effective key reduction.' },
    ],
    paper: [
      { paper: 'aes', why: 'The standard defines the three AES key sizes and full round counts used as this comparison’s brute-force baselines.' },
      { paper: 'biclique', why: 'The summary tables give the full-round single-key biclique complexities plotted in the comparison.' },
      { paper: 'minimal', why: 'The tables separate without-SIM rows from higher-memory sieve-in-the-middle variants and support the displayed qualifications.' },
      { paper: 'related', why: 'The attack model requires related keys and supplies the full-round AES-192 and AES-256 complexities shown here.' },
    ],
    challenge: [
      { paper: 'tetra', why: 'The paper describes how TEA1 turns the 80-bit key into a 32-bit register. This Challenge recovers that register from known keystream; it does not recover the 80-bit key.' },
    ],
  },
  labels: {
    cipher: 'The Cipher',
    reduction: 'The Reduction',
    break: 'The Break',
    paper: 'Paper vs Practice',
    challenge: 'Challenge',
  },
} as const satisfies ReadingData;

export function withReading(id: string, card: StudentExerciseCard): StudentExerciseCard {
  return withReadingNotes(READING_DATA, id, card);
}

export function readingSectionMarkup(): string {
  return renderReadingSection(READING_DATA, {
    exhibitOrder: ['cipher', 'reduction', 'break', 'paper', 'challenge'],
  });
}
