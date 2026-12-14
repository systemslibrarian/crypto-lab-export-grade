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
  createRegisterRecoveryChallenge,
} from './challenge/register-recovery';
import { withReading } from './reading';

export const PYTHON_STARTER = starter;
export const PYTHON_WINDOW_SEARCH = solution;

const exercise: StudentExercise<Uint8Array> = {
  id: 'export-grade-register-recovery',
  label: 'Recover the TEA1 working register',
  description:
    'Search the declared candidate window, match the known keystream, and return the unique four-byte TEA1 working register.',
  inputHint: 'Return exactly four bytes in big-endian order: most significant register byte first.',
  apiHint:
    'def recover(oracle) calls info() for the public frame, window and target; keystream({"register": int, "count": int}) tests a candidate.',
  metric: {
    kind: 'recovery',
    explanation:
      `Recovery success is the fraction of fresh ${CHALLENGE_WINDOW_SIZE}-candidate windows for which the exact four-byte register is returned after its complete known stream is queried. A blind candidate succeeds with probability 1/${CHALLENGE_WINDOW_SIZE}; exhaustive search should recover every declared trial.`,
  },
  card: withReading('challenge', {
    construction:
      'TEA1 accepts an eighty-bit key, but its generator runs from the four-byte register produced by the published key-loading step.',
    game:
      'A fresh frame and register are sampled. The oracle gives the containing window and known keystream; return the unique matching register in big-endian bytes.',
    budget:
      `${CHALLENGE_QUERY_BUDGET} counted keystream calls and two public info calls. A keystream call takes one register inside the declared window and from one through ${CHALLENGE_KNOWN_BYTES} output bytes.`,
    predict:
      `The reference search predicts exact recovery on every trial. Blind selection has probability 1/${CHALLENGE_WINDOW_SIZE}; the checker also compares withheld bytes.`,
  }),
  starter: 'async function attack(_oracle) { return new Uint8Array(4); }',
  python: {
    starter,
    apiHint: `def recover(oracle) -> bytes returns exactly ${CHALLENGE_REGISTER_BYTES} big-endian bytes.`,
  },
  worked: {
    source: 'async function attack(_oracle) { return new Uint8Array(4); }',
    pythonSource: solution,
    title: 'Search the declared register window',
    prediction: 'Exactly one candidate reproduces the eight public bytes; the returned register then reproduces the withheld bytes.',
    explanation:
      'The solution enumerates only the declared teaching window and asks the authoritative TEA1 oracle for each candidate’s stream. It recovers the generator’s reduced working register, not the original eighty-bit input key and not a production TETRA secret.',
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
    goal: 'Recover TEA1’s four-byte working register from a bounded known-keystream search.',
    intro:
      'The cipher accepts a longer input key than the generator actually retains. Your program searches the declared working-register window and measures whether it finds the exact hidden value. The experiment demonstrates the cost of the reduction without treating the original key or a deployed radio as recovered.',
    rules:
      `Each trial samples a fresh frame and uniformly positioned register inside a ${CHALLENGE_WINDOW_SIZE}-candidate window. info() exposes the public frame, window start and size, eight known keystream bytes, return width and query budget. keystream({ register, count }) accepts a candidate inside that window and a count from one through eight. A win requires the exact four-byte big-endian register, a transcript query that reproduced all eight known bytes, and a match on two withheld upstream-KAT bytes. Invalid calls, malformed returns, exceptions and timeouts fail closed.`,
    runtimeHint:
      'Every trial receives a fresh Python namespace, frame and register. Python runs in an isolated worker with an external deadline; a timeout terminates it and a later Run starts clean.',
    traceHint:
      'The transcript contains only public trial data and the candidate streams your program requested. It never prints the hidden register unless your program returns it.',
    languages: ['python'],
    classroom: {
      title: 'A classroom experiment',
      steps: [
        'Predict the blind one-in-window baseline.',
        'Read the public frame, candidate window and known stream.',
        'Search candidates and return the unique match as four big-endian bytes.',
        'Keep the conclusion scoped to the reduced register and bounded teaching window.',
      ],
      handIn:
        'Submit your Python program, completed run identifier, successes and Wilson interval, plus one sentence distinguishing the working register from the original input key.',
    },
    defaultTrials: 10,
    maxTrials: 20,
    pythonKit: {
      href: 'export-grade-python-kit.zip',
      label: 'Download the Python kit',
    },
    exportFilename: 'export-grade-register-recovery.json',
  });
}
