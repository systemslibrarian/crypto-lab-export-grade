import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import {
  CHALLENGE_KNOWN_BYTES,
  CHALLENGE_QUERY_BUDGET,
  CHALLENGE_REGISTER_BYTES,
  CHALLENGE_WINDOW_SIZE,
  CHALLENGE_WITHHELD_BYTES,
  createRegisterRecoveryChallenge,
  type RegisterRecoveryPlatform,
} from './register-recovery';

const fixture = JSON.parse(
  readFileSync(new URL('../../python/fixtures/oracle-fixtures.json', import.meta.url), 'utf8'),
) as {
  frame_number: number;
  register: number;
  window_start: number;
  window_size: number;
  known_bytes: number;
  target_stream_hex: string;
  withheld_stream_hex: string;
};

const bytes = (hex: string): Uint8Array =>
  Uint8Array.from(hex.match(/../g)!.map((byte) => Number.parseInt(byte, 16)));

function platform(
  overrides: Partial<{ frameNumber: number; register: number }> = {},
): RegisterRecoveryPlatform {
  return {
    frameNumber: () => overrides.frameNumber ?? fixture.frame_number,
    register: () => overrides.register ?? fixture.register,
  };
}

describe('Export Grade register-recovery Challenge contract', () => {
  it('pins the bounded game, return width and blind baseline', () => {
    expect(CHALLENGE_WINDOW_SIZE).toBe(256);
    expect(CHALLENGE_QUERY_BUDGET).toBe(256);
    expect(CHALLENGE_KNOWN_BYTES).toBe(8);
    expect(CHALLENGE_WITHHELD_BYTES).toBe(2);
    expect(CHALLENGE_REGISTER_BYTES).toBe(4);
    expect(1 / CHALLENGE_WINDOW_SIZE).toBeCloseTo(1 / 256, 16);
  });

  it('reproduces the independently checked upstream KAT fixture', async () => {
    const game = createRegisterRecoveryChallenge(platform());
    const info = await game.oracles.info(undefined) as {
      frame_number: number;
      window_start: number;
      window_size: number;
      known_bytes: number;
      target_stream: Uint8Array;
    };
    expect(info).toMatchObject({
      frame_number: fixture.frame_number,
      window_start: fixture.window_start,
      window_size: fixture.window_size,
      known_bytes: fixture.known_bytes,
    });
    expect(info.target_stream).toEqual(bytes(fixture.target_stream_hex));
    const whole = await game.oracles.keystream({
      register: fixture.register,
      count: CHALLENGE_KNOWN_BYTES,
    });
    expect(whole).toEqual(bytes(fixture.target_stream_hex));
  });

  it('wins only for the exact big-endian register after its full known stream was queried', async () => {
    const answer = fixture.register.toString(16).padStart(8, '0');
    const game = createRegisterRecoveryChallenge(platform());
    await game.oracles.keystream({ register: fixture.register, count: CHALLENGE_KNOWN_BYTES });
    const win = await game.finish(game.parseResult(bytes(answer)));
    expect(win.won).toBe(true);
    expect(win.record).toMatchObject({
      exact_register: true,
      queried_known_stream: true,
      withheld_stream_match: true,
    });

    const unqueried = createRegisterRecoveryChallenge(platform());
    const unqueriedOutcome = await unqueried.finish(unqueried.parseResult(bytes(answer)));
    expect(unqueriedOutcome.won).toBe(false);
    expect(unqueriedOutcome.record).toMatchObject({
      exact_register: true,
      queried_known_stream: false,
      withheld_stream_match: true,
    });

    const wrong = createRegisterRecoveryChallenge(platform());
    await wrong.oracles.keystream({ register: fixture.register, count: CHALLENGE_KNOWN_BYTES });
    const wrongOutcome = await wrong.finish(wrong.parseResult(bytes('c24e273a')));
    expect(wrongOutcome.won).toBe(false);
    expect(wrongOutcome.record).toMatchObject({
      exact_register: false,
      withheld_stream_match: false,
    });

    const shortQuery = createRegisterRecoveryChallenge(platform());
    await shortQuery.oracles.keystream({ register: fixture.register, count: 1 });
    const shortQueryOutcome = await shortQuery.finish(shortQuery.parseResult(bytes(answer)));
    expect(shortQueryOutcome.won).toBe(false);
    expect(shortQueryOutcome.record).toMatchObject({
      exact_register: true,
      queried_known_stream: false,
      withheld_stream_match: true,
    });
  });

  it('rejects malformed results and oracle inputs with their actual cause', async () => {
    const game = createRegisterRecoveryChallenge(platform());
    expect(() => game.parseResult('c24e273b')).toThrow(/byte array/);
    expect(() => game.parseResult(new Uint8Array(3))).toThrow(/exactly 4 bytes/);
    expect(() => game.parseResult(new Uint8Array(5))).toThrow(/exactly 4 bytes/);
    await expect(game.oracles.keystream({ register: fixture.register })).rejects.toThrow(/exactly/);

    const outside = createRegisterRecoveryChallenge(platform());
    await expect(outside.oracles.keystream({
      register: fixture.window_start - 1,
      count: 1,
    })).rejects.toThrow(/outside/);

    const upperOutside = createRegisterRecoveryChallenge(platform());
    await expect(upperOutside.oracles.keystream({
      register: fixture.window_start + CHALLENGE_WINDOW_SIZE,
      count: 1,
    })).rejects.toThrow(/outside/);

    const invalidCount = createRegisterRecoveryChallenge(platform());
    await expect(invalidCount.oracles.keystream({
      register: fixture.register,
      count: CHALLENGE_KNOWN_BYTES + 1,
    })).rejects.toThrow(/1 through 8/);
  });

  it('enforces the query and public-call budgets', async () => {
    const game = createRegisterRecoveryChallenge(platform());
    await game.oracles.info(undefined);
    await game.oracles.info(undefined);
    await expect(game.oracles.info(undefined)).rejects.toThrow(/at most 2/);

    const queries = createRegisterRecoveryChallenge(platform());
    for (let offset = 0; offset < CHALLENGE_QUERY_BUDGET; offset += 1) {
      await queries.oracles.keystream({ register: fixture.window_start + offset, count: 1 });
    }
    await expect(queries.oracles.keystream({
      register: fixture.window_start,
      count: 1,
    })).rejects.toThrow(/Over budget.*256/s);
  });

  it('rejects invalid platform samples before exposing an oracle', () => {
    expect(() => createRegisterRecoveryChallenge(platform({ frameNumber: -1 }))).toThrow(/frame number/);
    expect(() => createRegisterRecoveryChallenge(platform({ frameNumber: 0x1_0000_0000 }))).toThrow(/frame number/);
    expect(() => createRegisterRecoveryChallenge(platform({ register: -1 }))).toThrow(/register/);
    expect(() => createRegisterRecoveryChallenge(platform({ register: 0x1_0000_0000 }))).toThrow(/register/);
  });
});
