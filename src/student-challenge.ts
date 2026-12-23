import 'crypto-lab-hidden-bit/experiments/style.css';
import {
  mountStudentWorkspace,
  type StudentExercise,
  type StudentWorkspace,
} from 'crypto-lab-hidden-bit/experiments';

import starter from '../python/starters/recover.py?raw';
import solution from '../python/solutions/window_search.py?raw';
import {
  CHALLENGE_KNOWN_BYTES,
  CHALLENGE_QUERY_BUDGET,
  CHALLENGE_REGISTER_BYTES,
  CHALLENGE_WINDOW_SIZE,
  CHALLENGE_WITHHELD_BYTES,
  createRegisterRecoveryChallenge,
} from './challenge/register-recovery';
import { withReading } from './reading';

export const PYTHON_STARTER = starter;
export const PYTHON_WINDOW_SEARCH = solution;

/** This game's calls and answer, in place of the shared reference's encrypt and forge examples. */
export const QUICK_REFERENCE_CALLS =
  'Synchronous functions receive the actual answer: <code>public = oracle.info()</code> and '
  + `<code>stream = oracle.keystream({"register": r, "count": ${CHALLENGE_KNOWN_BYTES}})</code>. `
  + 'An <code>async def recover</code> program must await every oracle call.';
export const QUICK_REFERENCE_RETURN =
  `Return shape: ${CHALLENGE_REGISTER_BYTES} bytes, most significant byte first, for example `
  + `<code>return r.to_bytes(${CHALLENGE_REGISTER_BYTES}, 'big')</code>.`;

const exercise: StudentExercise<Uint8Array> = {
  id: 'export-grade-register-recovery',
  label: 'Recover the TEA1 working register',
  description:
    `Test the registers in the given window, find the one whose keystream matches the ${CHALLENGE_KNOWN_BYTES} known bytes, and return it as ${CHALLENGE_REGISTER_BYTES} bytes.`,
  inputHint: `Return exactly ${CHALLENGE_REGISTER_BYTES} bytes, most significant byte first (big-endian), for example register.to_bytes(${CHALLENGE_REGISTER_BYTES}, "big").`,
  apiHint:
    `oracle.info() gives the frame, the window and the ${CHALLENGE_KNOWN_BYTES} known bytes; oracle.keystream({"register": r, "count": n}) returns the first n keystream bytes of register r.`,
  metric: {
    kind: 'recovery',
    explanation:
      `Success rate: the share of fresh games in which your program returned the exact register and had asked keystream() for all ${CHALLENGE_KNOWN_BYTES} bytes of that register. A program that tests one random register in the window wins with probability 1/${CHALLENGE_WINDOW_SIZE}.`,
  },
  card: withReading('challenge', {
    construction:
      `TEA1 takes an 80-bit key, but its key-loading step turns the key into one ${CHALLENGE_REGISTER_BYTES}-byte (32-bit) register. The keystream depends only on that register and the public frame number.`,
    game:
      `Each game picks a fresh random frame and register. info() gives the frame, a window of ${CHALLENGE_WINDOW_SIZE} registers that holds the hidden one, and the first ${CHALLENGE_KNOWN_BYTES} keystream bytes. Return the hidden register as ${CHALLENGE_REGISTER_BYTES} bytes, most significant byte first.`,
    budget:
      `${CHALLENGE_QUERY_BUDGET} keystream calls and 2 info calls in one game. One keystream call takes one register inside the window and a count from 1 to ${CHALLENGE_KNOWN_BYTES}.`,
    predict:
      'In how many of 10 games does a program win that tests every register in the window? And a program that tests only the first 128 registers?',
  }),
  starter: 'async function attack(_oracle) { return new Uint8Array(4); }',
  python: {
    starter,
    apiHint: `def recover(oracle) -> bytes returns exactly ${CHALLENGE_REGISTER_BYTES} big-endian bytes.`,
  },
  worked: {
    source: 'async function attack(_oracle) { return new Uint8Array(4); }',
    pythonSource: solution,
    title: 'Test every register in the window',
    prediction: `Exactly one register in the window gives the ${CHALLENGE_KNOWN_BYTES} known bytes, so this program wins every game.`,
    explanation:
      `The program asks the oracle for the ${CHALLENGE_KNOWN_BYTES}-byte keystream of each of the ${CHALLENGE_WINDOW_SIZE} registers in the window and returns the one that matches the known bytes. A wrong register matches only by chance, about 1 time in 2^64. On real traffic the same search must cover all 2^32 registers; the tab The Wall uses your own measured speed to estimate how long that takes. A cipher that kept all 80 key bits would need up to 2^80 tries. The result is the 32-bit working register, not the original 80-bit key and not a secret of any real radio.`,
  },
  createGame: () => createRegisterRecoveryChallenge(),
};

export function mountExportGradeChallenge(panel: HTMLElement): StudentWorkspace {
  panel.classList.add('student-workspace');
  panel.setAttribute('aria-label', 'Challenge');
  return mountStudentWorkspace(panel, {
    exercises: [exercise],
    kind: 'Recover',
    level: 'Intermediate',
    heading: 'Challenge',
    kicker: 'STUDENT-WRITTEN PYTHON',
    goal: 'Find TEA1’s hidden 4-byte working register by testing the registers in a small window against known keystream.',
    intro:
      `TEA1 takes an 80-bit key, but its keystream depends only on a 32-bit register made from that key. So an attacker who knows some keystream has to search only 2^32 registers, not 2^80 keys. In this Challenge the search is cut down to a window of ${CHALLENGE_WINDOW_SIZE} registers, so that it fits in the browser. Your program finds the one register that gives the known keystream.`,
    rules:
      `Each game picks a fresh random frame number and a fresh random register. The register is one of the ${CHALLENGE_WINDOW_SIZE} registers in a window. info() gives the frame number, the window start and size, the first ${CHALLENGE_KNOWN_BYTES} keystream bytes (target_stream), the answer length and the call budget; you may call it at most 2 times. keystream({"register": r, "count": n}) returns the first n keystream bytes of register r, for r inside the window and n from 1 to ${CHALLENGE_KNOWN_BYTES}; you may call it at most ${CHALLENGE_QUERY_BUDGET} times. You win when you return the exact register as ${CHALLENGE_REGISTER_BYTES} bytes, most significant byte first, and your program asked keystream() for all ${CHALLENGE_KNOWN_BYTES} bytes of that register. The game also checks the next ${CHALLENGE_WITHHELD_BYTES} keystream bytes of your register, which you never see; with the exact register they always match. A call outside these rules, a return value that is not ${CHALLENGE_REGISTER_BYTES} bytes, an exception or a time-out (4 seconds) ends the game as an error, never as a win.`,
    runtimeHint:
      'Every game starts your program again, with a fresh frame and register. Python runs in a separate worker. If one game takes longer than 4 seconds, the worker is stopped, and the next run starts a new one.',
    traceHint:
      'The transcript lists every call of the last game: what your program sent and what came back. The hidden register appears there only if your program sent it in a keystream() call.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Predict: what share of games does a program win that tests every register in the window? And a program that tests only the first 128 registers?',
        'Run the starter and read what info() gives: the frame, the window and the known bytes.',
        `Write the search: test the registers in the window and return the one that matches, as ${CHALLENGE_REGISTER_BYTES} bytes, most significant byte first.`,
        'Run 20 games with each of the two programs and compare the success rates with your predictions.',
        `Discuss: a real attack must search all 2^32 registers, not a window of ${CHALLENGE_WINDOW_SIZE}. Why does the 80-bit key not give 80-bit security here?`,
      ],
      handIn:
        'Hand in your Python program and the exported experiment JSON of one complete batch, with one sentence on the difference between the 32-bit working register and the 80-bit key.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: {
      href: 'export-grade-python-kit.zip',
      label: 'Download the Python kit',
    },
    exportFilename: 'export-grade-register-recovery.json',
    onMount: (mounted) => {
      for (const item of mounted.querySelectorAll('#student-python-reference li')) {
        const text = item.textContent ?? '';
        if (text.includes('oracle.encrypt(m)')) item.innerHTML = QUICK_REFERENCE_CALLS;
        else if (text.startsWith('Return shapes:')) item.innerHTML = QUICK_REFERENCE_RETURN;
      }
    },
  });
}
