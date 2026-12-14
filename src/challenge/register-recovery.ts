import {
  createBudgetedGame,
  readBytes,
  type KitLogEntry,
  type StudentGame,
} from 'crypto-lab-hidden-bit/experiments';

import { tea1ExpandIv, tea1Inner } from '../tea1/core';

export const CHALLENGE_WINDOW_BITS = 8;
export const CHALLENGE_WINDOW_SIZE = 2 ** CHALLENGE_WINDOW_BITS;
export const CHALLENGE_KNOWN_BYTES = 8;
export const CHALLENGE_WITHHELD_BYTES = 2;
export const CHALLENGE_REGISTER_BYTES = 4;
export const CHALLENGE_QUERY_BUDGET = CHALLENGE_WINDOW_SIZE;

export interface RegisterRecoveryPlatform {
  frameNumber(): number;
  register(): number;
}

function randomWord(): number {
  const words = new Uint32Array(1);
  crypto.getRandomValues(words);
  return words[0] >>> 0;
}

const webPlatform: RegisterRecoveryPlatform = {
  frameNumber: randomWord,
  register: randomWord,
};

function registerBytes(register: number): Uint8Array {
  return Uint8Array.from([register >>> 24, register >>> 16, register >>> 8, register]);
}

function bytesEqual(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((byte, index) => byte === right[index]);
}

interface KeystreamQuery {
  register: number;
  count: number;
}

function parseQuery(raw: unknown, start: number): KeystreamQuery {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw instanceof Uint8Array) {
    throw new TypeError('oracle.keystream expects { register: int, count: int }.');
  }
  const record = raw as Record<string, unknown>;
  const keys = Object.keys(record).sort();
  if (keys.length !== 2 || keys[0] !== 'count' || keys[1] !== 'register') {
    throw new TypeError('oracle.keystream expects exactly { register: int, count: int }.');
  }
  const register = record.register;
  const count = record.count;
  if (typeof register !== 'number' || !Number.isInteger(register)) {
    throw new TypeError('oracle.keystream: register must be an integer.');
  }
  if (register < start || register >= start + CHALLENGE_WINDOW_SIZE) {
    throw new RangeError('oracle.keystream: register is outside this trial’s declared window.');
  }
  if (typeof count !== 'number' || !Number.isInteger(count)) {
    throw new TypeError('oracle.keystream: count must be an integer.');
  }
  if (count < 1 || count > CHALLENGE_KNOWN_BYTES) {
    throw new RangeError(`oracle.keystream: count must be from 1 through ${CHALLENGE_KNOWN_BYTES}.`);
  }
  return { register: register >>> 0, count };
}

function hasMatchingQuery(log: readonly KitLogEntry[], register: number, target: Uint8Array): boolean {
  return log.some((entry) => {
    if (entry.method !== 'keystream' || !(entry.output instanceof Uint8Array)) return false;
    const input = entry.input as Partial<KeystreamQuery> | null;
    return input?.register === register
      && input.count === CHALLENGE_KNOWN_BYTES
      && bytesEqual(entry.output, target);
  });
}

/** Recover the four-byte TEA1 generator register in a fresh bounded window.
 * The lab's existing TEA1 core remains the sole browser oracle. */
export function createRegisterRecoveryChallenge(
  platform: RegisterRecoveryPlatform = webPlatform,
): StudentGame<Uint8Array> {
  const frameNumber = platform.frameNumber();
  const secretRegister = platform.register();
  if (!Number.isInteger(frameNumber) || frameNumber < 0 || frameNumber > 0xffff_ffff) {
    throw new Error('Recovery platform returned an invalid frame number.');
  }
  if (!Number.isInteger(secretRegister) || secretRegister < 0 || secretRegister > 0xffff_ffff) {
    throw new Error('Recovery platform returned an invalid TEA1 register.');
  }

  const frame = frameNumber >>> 0;
  const secret = secretRegister >>> 0;
  const windowStart = (secret & ~(CHALLENGE_WINDOW_SIZE - 1)) >>> 0;
  const challengeStream = tea1Inner(
    tea1ExpandIv(frame),
    secret,
    CHALLENGE_KNOWN_BYTES + CHALLENGE_WITHHELD_BYTES,
  );
  const target = challengeStream.slice(0, CHALLENGE_KNOWN_BYTES);
  const withheld = challengeStream.slice(CHALLENGE_KNOWN_BYTES);

  let survivors = 0;
  for (let offset = 0; offset < CHALLENGE_WINDOW_SIZE; offset += 1) {
    const candidate = (windowStart + offset) >>> 0;
    const stream = tea1Inner(tea1ExpandIv(frame), candidate, CHALLENGE_KNOWN_BYTES);
    if (bytesEqual(stream, target)) survivors += 1;
  }
  if (survivors !== 1) {
    throw new Error('Recovery platform produced a trial without one unique known-stream survivor.');
  }

  return createBudgetedGame({
    budget: CHALLENGE_QUERY_BUDGET,
    publicLimit: 2,
    methods: {
      info: {
        counted: false,
        run: () => ({
          frame_number: frame,
          window_start: windowStart,
          window_size: CHALLENGE_WINDOW_SIZE,
          known_bytes: CHALLENGE_KNOWN_BYTES,
          target_stream: target.slice(),
          return_bytes: CHALLENGE_REGISTER_BYTES,
          query_budget: CHALLENGE_QUERY_BUDGET,
        }),
      },
      keystream: {
        counted: true,
        run: (raw) => {
          const query = parseQuery(raw, windowStart);
          return tea1Inner(tea1ExpandIv(frame), query.register, query.count);
        },
      },
    },
    parseResult(raw) {
      return readBytes(raw, 'recover(oracle)', { exact: CHALLENGE_REGISTER_BYTES });
    },
    judge(answer, log) {
      const exactRegister = bytesEqual(answer, registerBytes(secret));
      const answerRegister = (
        (answer[0] << 24)
        | (answer[1] << 16)
        | (answer[2] << 8)
        | answer[3]
      ) >>> 0;
      const answerStream = tea1Inner(
        tea1ExpandIv(frame),
        answerRegister,
        CHALLENGE_KNOWN_BYTES + CHALLENGE_WITHHELD_BYTES,
      );
      const withheldMatch = bytesEqual(answerStream.slice(CHALLENGE_KNOWN_BYTES), withheld);
      const queriedMatch = hasMatchingQuery(log, secret, target);
      const won = exactRegister && withheldMatch && queriedMatch;
      return {
        won,
        title: won ? 'Working register recovered' : 'Working register rejected',
        detail: won
          ? 'The returned four bytes are this trial’s exact TEA1 register, the program queried its complete known stream, and the candidate reproduced the withheld bytes.'
          : !exactRegister
            ? 'The returned four bytes do not equal this trial’s hidden TEA1 working register.'
            : !queriedMatch
              ? 'The register is exact, but the transcript does not contain its complete eight-byte known stream.'
              : 'The returned register did not reproduce the independently withheld stream bytes.',
        record: {
          exact_register: exactRegister,
          queried_known_stream: queriedMatch,
          withheld_stream_match: withheldMatch,
          window_size: CHALLENGE_WINDOW_SIZE,
          known_bytes: CHALLENGE_KNOWN_BYTES,
          withheld_bytes: CHALLENGE_WITHHELD_BYTES,
          query_budget: CHALLENGE_QUERY_BUDGET,
        },
      };
    },
  });
}
