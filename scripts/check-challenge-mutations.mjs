/** Tier A Challenge mutations. Every mutant builds, changes the production
 * artifact, fails its named owner, and is restored in an isolated copy. */
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { cpSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const temporary = mkdtempSync(join(tmpdir(), 'export-grade-challenge-mutations-'));
const sourceFile = 'src/challenge/register-recovery.ts';
const testFile = 'src/challenge/register-recovery.test.ts';
const original = readFileSync(join(root, sourceFile), 'utf8');

const owners = {
  'transcript condition omitted from win': 'wins only for the exact big-endian register after its full known stream was queried',
  'wrong register marked exact': 'wins only for the exact big-endian register after its full known stream was queried',
  'last register byte ignored': 'wins only for the exact big-endian register after its full known stream was queried',
  'withheld comparison forced true': 'wins only for the exact big-endian register after its full known stream was queried',
  'one-byte query accepted as full evidence': 'wins only for the exact big-endian register after its full known stream was queried',
  'big-endian high byte decoded from the tail': 'wins only for the exact big-endian register after its full known stream was queried',
  'two-hundred-fifty-seventh query allowed': 'enforces the query and public-call budgets',
  'three-byte return accepted': 'rejects malformed results and oracle inputs with their actual cause',
  'upper window endpoint accepted': 'rejects malformed results and oracle inputs with their actual cause',
  'out-of-range platform register accepted': 'rejects invalid platform samples before exposing an oracle',
  'fixed frame for every game': 'draws a fresh frame and register for every game',
  'fixed register for every game': 'draws a fresh frame and register for every game',
  'info discloses the register': 'discloses only the public facts of a game',
  'third info call allowed': 'enforces the query and public-call budgets',
  'zero-byte count accepted': 'rejects every other query shape with its cause',
  'fractional register accepted': 'rejects every other query shape with its cause',
  'failure explanation picks the wrong cause': 'explains each outcome in plain words',
};

const mutations = [
  ['transcript condition omitted from win', 'const won = exactRegister && withheldMatch && queriedMatch;', 'const won = exactRegister && withheldMatch;'],
  ['wrong register marked exact', 'const exactRegister = bytesEqual(answer, registerBytes(secret));', 'const exactRegister = bytesEqual(answer, registerBytes(secret)) || true;'],
  ['last register byte ignored', 'const exactRegister = bytesEqual(answer, registerBytes(secret));', 'const exactRegister = bytesEqual(answer.subarray(0, 3), registerBytes(secret).subarray(0, 3));'],
  ['withheld comparison forced true', 'const withheldMatch = bytesEqual(answerStream.slice(CHALLENGE_KNOWN_BYTES), withheld);', 'const withheldMatch = bytesEqual(answerStream.slice(CHALLENGE_KNOWN_BYTES), withheld) || true;'],
  [
    'one-byte query accepted as full evidence',
    '&& input.count === CHALLENGE_KNOWN_BYTES\n      && bytesEqual(entry.output, target);',
    "&& typeof input.count === 'number' && input.count >= 1\n      && bytesEqual(entry.output, target.subarray(0, input.count));",
  ],
  ['big-endian high byte decoded from the tail', '(answer[0] << 24)', '(answer[3] << 24)'],
  ['two-hundred-fifty-seventh query allowed', 'export const CHALLENGE_QUERY_BUDGET = CHALLENGE_WINDOW_SIZE;', 'export const CHALLENGE_QUERY_BUDGET = CHALLENGE_WINDOW_SIZE + 1;'],
  ['three-byte return accepted', "{ exact: CHALLENGE_REGISTER_BYTES }", '{ min: CHALLENGE_REGISTER_BYTES - 1, max: CHALLENGE_REGISTER_BYTES }'],
  ['upper window endpoint accepted', 'register >= start + CHALLENGE_WINDOW_SIZE', 'register > start + CHALLENGE_WINDOW_SIZE'],
  ['out-of-range platform register accepted', 'secretRegister > 0xffff_ffff', 'secretRegister > 0x1_0000_0000'],
  ['fixed frame for every game', 'frameNumber: randomWord,', 'frameNumber: () => 0x11111111,'],
  ['fixed register for every game', 'register: randomWord,', 'register: () => 0xc24e273b,'],
  ['info discloses the register', '          return_bytes: CHALLENGE_REGISTER_BYTES,', '          return_bytes: CHALLENGE_REGISTER_BYTES,\n          register: secret,'],
  ['third info call allowed', 'publicLimit: 2,', 'publicLimit: 3,'],
  ['zero-byte count accepted', 'count < 1 ||', 'count < 0 ||'],
  ['fractional register accepted', "if (typeof register !== 'number' || !Number.isInteger(register)) {", "if (typeof register !== 'number') {"],
  ['failure explanation picks the wrong cause', ': !exactRegister', ': exactRegister'],
];

function run(command, args) {
  return spawnSync(command, args, {
    cwd: temporary,
    encoding: 'utf8',
    timeout: 600_000,
    maxBuffer: 32 * 1024 * 1024,
  });
}

function requirePass(command, args, label) {
  const result = run(command, args);
  if (result.error || result.status !== 0) throw new Error(`${label}\n${result.stdout}\n${result.stderr}`);
  return result;
}

function artifactHash() {
  const dist = join(temporary, 'dist');
  const files = [];
  const walk = (directory) => {
    for (const entry of readdirSync(directory).sort()) {
      const path = join(directory, entry);
      if (statSync(path).isDirectory()) walk(path);
      else files.push(path);
    }
  };
  walk(dist);
  const hash = createHash('sha256');
  for (const file of files) {
    hash.update(relative(dist, file));
    hash.update(readFileSync(file));
  }
  return hash.digest('hex');
}

const build = () => {
  requirePass('npm', ['run', 'build'], 'production build failed');
  return artifactHash();
};
const test = () => run('npx', ['vitest', 'run', testFile]);
const restore = () => writeFileSync(join(temporary, sourceFile), original);
const skipped = new Set([
  '.git', 'node_modules', 'dist', 'coverage', 'test-results', 'playwright-report',
  'mutation-logs', '__pycache__',
]);
const evidence = {
  recordedAt: new Date().toISOString(),
  baselinePassed: false,
  baselineArtifactSha256: '',
  sourceSha256: createHash('sha256').update(original).digest('hex'),
  mutations: [],
  restored: false,
  restoredArtifactSha256: '',
  allKilled: false,
};

try {
  cpSync(root, temporary, {
    recursive: true,
    filter: (path) => !skipped.has(relative(root, path).split(/[\\/]/)[0]),
  });
  symlinkSync(join(root, 'node_modules'), join(temporary, 'node_modules'), 'dir');
  const baselineTest = test();
  if (baselineTest.status !== 0) throw new Error(`baseline focused test failed\n${baselineTest.stdout}\n${baselineTest.stderr}`);
  evidence.baselinePassed = true;
  evidence.baselineArtifactSha256 = build();
  for (const [name, before, after] of mutations) {
    restore();
    const current = readFileSync(join(temporary, sourceFile), 'utf8');
    if (current.split(before).length !== 2) throw new Error(`${name}: mutation anchor must occur exactly once`);
    writeFileSync(join(temporary, sourceFile), current.replace(before, after));
    const mutantArtifactSha256 = build();
    if (mutantArtifactSha256 === evidence.baselineArtifactSha256) {
      throw new Error(`${name}: production artifact did not change`);
    }
    const result = test();
    const output = (result.stdout + result.stderr).replace(/\x1b\[[0-9;]*m/g, '');
    const owner = owners[name];
    if (result.status === 0 || !output.includes(owner) || !/AssertionError|expected|promise rejected/.test(output)) {
      throw new Error(`${name}: named owner did not kill the mutant\n${output}`);
    }
    evidence.mutations.push({ name, owner, mutantArtifactSha256, killed: true });
    console.log(`KILLED: ${name} (${owner}).`);
  }
  restore();
  const restoredTest = test();
  evidence.restoredArtifactSha256 = build();
  evidence.restored = restoredTest.status === 0
    && evidence.restoredArtifactSha256 === evidence.baselineArtifactSha256
    && readFileSync(join(temporary, sourceFile), 'utf8') === original
    && readFileSync(join(root, sourceFile), 'utf8') === original;
  if (!evidence.restored) throw new Error('restoration did not return the exact source, artifact and passing test');
  evidence.allKilled = evidence.mutations.length === mutations.length;
  console.log(`All ${mutations.length} Challenge mutations were killed; exact artifact and focused tests restored.`);
  writeFileSync(join(root, 'mutation-evidence-challenge.json'), `${JSON.stringify(evidence, null, 2)}\n`);
} finally {
  rmSync(temporary, { recursive: true, force: true });
}
