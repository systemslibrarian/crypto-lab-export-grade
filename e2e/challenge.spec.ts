import { readFileSync } from 'node:fs';
import { expect, test, type Page } from '@playwright/test';

const SOLUTION = readFileSync(new URL('../python/solutions/window_search.py', import.meta.url), 'utf8');
// The worked solution with its key idea removed: it compares only the first keystream
// byte, so the transcript never holds the full 8-byte stream of its answer. It cannot win.
const CONTROL = SOLUTION
  .replace('"count": public["known_bytes"]', '"count": 1')
  .replace('stream == public["target_stream"]', 'stream == public["target_stream"][:1]');
const NEGATIVE = `def recover(oracle) -> bytes:
    public = oracle.info()
    oracle.keystream({"register": public["window_start"], "count": public["known_bytes"]})
    return bytes(4)
`;

async function enter(page: Page): Promise<void> {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('./#challenge');
  await expect(page.locator('#student-code')).toBeVisible({ timeout: 180_000 });
}

async function runBatch(page: Page, source: string, trials: number): Promise<number> {
  await page.locator('#student-code').fill(source);
  await page.locator('#student-trials').fill(String(trials));
  await page.locator('#student-run').click();
  await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 180_000 });
  await expect(page.locator('#student-completed')).toHaveText(String(trials));
  return Number(await page.locator('#student-wins').textContent());
}

test.describe('Python TEA1 register-recovery Challenge', () => {
  test.setTimeout(300_000);

  test('uses the standard entry, final tab, lazy runtime, deep links and shared release', async ({ page }) => {
    const pyodideRequests: string[] = [];
    page.on('request', (request) => {
      if (request.url().includes('/pyodide/')) pyodideRequests.push(request.url());
    });
    await page.goto('.');
    await expect(page.locator('.cl-hero + .challenge-callout a')).toHaveText(
      '🎯 Challenge — write your own attack in Python and measure it →',
    );
    await expect(page.getByRole('tab').last()).toHaveText(/Challenge/);
    // The strip's number is aria-hidden, so the tab is named by its title alone.
    await expect(page.getByRole('tab').last()).toHaveAccessibleName('Challenge');
    await expect(page.locator('#further-reading')).toBeVisible();
    await expect(page.locator('main #further-reading')).toHaveCount(0);
    expect(pyodideRequests).toEqual([]);

    for (const anchor of ['student-adversary', 'attack-challenge', 'challenge']) {
      await page.goto(`./#${anchor}`);
      await expect(page).toHaveURL(/#challenge$/);
      await expect(page.getByRole('tab', { name: /Challenge/ })).toHaveAttribute('aria-selected', 'true');
      await expect(page.locator('#student-code')).toBeVisible({ timeout: 180_000 });
    }
    await expect(page.locator('#challenge h2').first()).toHaveText('Challenge');
    await expect(page.locator('.challenge-kind')).toHaveText('Recover');
    await expect(page.locator('.challenge-level')).toHaveText('Intermediate');
    await expect(page.locator('#challenge')).toHaveAttribute('data-language', 'python');
    await expect(page.locator('input[name="student-language"]')).toHaveCount(0);
    await expect(page.locator('#student-code')).toHaveValue(/^def recover\(oracle\) -> bytes:/);
    expect(
      await page.locator('[data-challenge-part]').evaluateAll((nodes) =>
        nodes.map((node) => (node as HTMLElement).dataset.challengePart),
      ),
    ).toEqual(['title', 'goal', 'intro', 'reference', 'editor', 'execution', 'results', 'solution', 'share', 'kit']);
    await expect(page.locator('#student-python-kit a')).toHaveAttribute('href', 'export-grade-python-kit.zip');
    await expect(page.locator('#challenge')).toHaveAttribute('data-runner-release', '2026.12.10.1');
    const reference = page.locator('#student-python-reference');
    await expect(reference).toContainText('oracle.keystream({"register": r, "count": 8})');
    await expect(reference).toContainText("return r.to_bytes(4, 'big')");
    await expect(reference).not.toContainText('oracle.encrypt');
    await expect(reference).not.toContainText('return m, t');
    // The page asks for a prediction before the first run, so nothing outside the closed solution answers it.
    await expect(page.locator('.student-card-facts')).toContainText('only the first 128 registers?');
    await expect(page.locator('#student-stat-explanation')).not.toContainText('every game');
    expect(pyodideRequests).toEqual([]);
  });

  test('the bounded search recovers every sampled register and the negative control never wins', async ({ page }) => {
    await enter(page);
    expect(await runBatch(page, SOLUTION, 10)).toBe(10);
    const firstId = await page.locator('#student-state').getAttribute('data-run-id');
    expect(CONTROL).not.toBe(SOLUTION);
    expect(CONTROL).toContain('"count": 1');
    expect(CONTROL).toContain('public["target_stream"][:1]');
    expect(await runBatch(page, CONTROL, 10)).toBe(0);
    expect(await runBatch(page, NEGATIVE, 10)).toBe(0);
    expect(await page.locator('#student-state').getAttribute('data-run-id')).not.toBe(firstId);
    await expect(page.locator('#student-stat-explanation')).toContainText('1/256');
  });

  test('edits retire results, no-op events preserve them, reruns are fresh and duplicates are ignored', async ({ page }) => {
    await enter(page);
    await page.locator('#student-code').fill(NEGATIVE);
    await page.locator('#student-trials').fill('10');
    await page.locator('#student-run').click();
    await page.locator('#student-run').dispatchEvent('click');
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 180_000 });
    const first = await page.locator('#student-state').getAttribute('data-run-id');
    await expect(page.locator('#student-batches-attempted')).toHaveText('1');
    await page.locator('#student-code').dispatchEvent('input');
    await page.locator('#student-trials').dispatchEvent('input');
    await expect(page.locator('#student-state')).toHaveAttribute('data-run-id', first!);
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'complete', { timeout: 180_000 });
    expect(await page.locator('#student-state').getAttribute('data-run-id')).not.toBe(first);
    await expect(page.locator('#student-batches-attempted')).toHaveText('2');
    await page.locator('#student-code').fill(`${NEGATIVE}\n# changed\n`);
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'retired');
    await expect(page.locator('#student-state')).toContainText('Run again');
  });

  test('wrong schemas, over-budget calls and student exceptions fail closed with their cause', async ({ page }) => {
    await enter(page);
    const sources: readonly [string, string][] = [
      ['def recover(oracle) -> bytes:\n    return "not bytes"\n', 'must be a byte array'],
      ['def recover(oracle) -> bytes:\n    oracle.info()\n    return bytes(3)\n', 'exactly 4 bytes'],
      [`def recover(oracle) -> bytes:
    public = oracle.info()
    oracle.keystream({"register": public["window_start"] + public["window_size"], "count": 8})
    return bytes(4)
`, 'outside this trial’s declared window'],
      [`def recover(oracle) -> bytes:
    public = oracle.info()
    query = {"register": public["window_start"], "count": 1}
    for _ in range(257):
        oracle.keystream(query)
    return bytes(4)
`, 'Over budget'],
      ["def recover(oracle) -> bytes:\n    raise ValueError('student boom')\n", 'student boom'],
    ];
    for (const [source, message] of sources) {
      await page.locator('#student-code').fill(source);
      await page.locator('#student-run').click();
      await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 180_000 });
      await expect(page.locator('#student-state')).toContainText(message);
      await expect(page.locator('#student-completed')).toHaveText('0');
    }
  });

  test('timeout terminates the worker and a later run starts clean', async ({ page }) => {
    await enter(page);
    await page.locator('#student-code').fill('def recover(oracle) -> bytes:\n    while True:\n        pass\n');
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 180_000 });
    await expect(page.locator('#student-state')).toContainText('time limit');
    expect(await runBatch(page, NEGATIVE, 10)).toBe(0);
  });

  test('runtime-load failure names the cause, links the kit, and later recovers', async ({ page }) => {
    await page.route('**/pyodide/**', (route) => route.fulfill({ status: 404, body: 'gone' }));
    await enter(page);
    await page.locator('#student-code').fill(NEGATIVE);
    await page.locator('#student-run').click();
    await expect(page.locator('#student-state')).toHaveAttribute('data-state', 'error', { timeout: 60_000 });
    await expect(page.locator('#student-state')).toContainText('Python could not be loaded');
    await expect(page.locator('#student-python-fallback a')).toHaveAttribute('href', 'export-grade-python-kit.zip');
    await page.unroute('**/pyodide/**');
    expect(await runBatch(page, NEGATIVE, 10)).toBe(0);
  });

  test('sharing stores only code, rejects oversized source and never auto-runs imported code', async ({ page, context }) => {
    await enter(page);
    await page.locator('#student-code').fill(`# ${'x'.repeat(9000)}\n${NEGATIVE}`);
    await page.locator('#student-share').click();
    await expect(page.locator('#student-share-status')).toContainText('too long to share as a link');

    await page.locator('#student-code').fill(NEGATIVE);
    await page.locator('#student-share').click();
    const link = await page.locator('#student-share-link').inputValue();
    const url = new URL(link);
    expect(url.search).toBe('');
    expect(url.hash.startsWith('#share=')).toBe(true);
    const second = await context.newPage();
    const requests: string[] = [];
    second.on('request', (request) => requests.push(request.url()));
    await second.goto(link);
    await expect(second.locator('#student-code')).toHaveValue(NEGATIVE);
    await expect(second.locator('#student-share-status')).toContainText('It has not been run');
    await expect(second.locator('#student-attempted')).toHaveText('0');
    expect(requests.some((request) => request.includes('share='))).toBe(false);
    expect(requests.some((request) => request.includes('/pyodide/'))).toBe(false);
    await second.close();
  });
});
