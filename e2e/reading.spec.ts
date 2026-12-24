import { expect, test } from '@playwright/test';

const EXPECTED = [
  'https://www.usenix.org/conference/usenixsecurity23/presentation/meijer',
  'https://doi.org/10.46586/tosc.v2025.i1.309-327',
  'https://doi.org/10.6028/NIST.FIPS.197-upd1',
  'https://eprint.iacr.org/2011/449',
  'https://eprint.iacr.org/2014/932',
  'https://doi.org/10.1007/978-3-642-10366-7_1',
  'https://doi.org/10.1007/978-3-642-03356-8_14',
  'https://doi.org/10.1007/978-3-031-22301-3_1',
] as const;

test('Further reading is visible outside main with pinned sources and matching DOI text', async ({ page }) => {
  await page.goto('.');
  const section = page.locator('#further-reading');
  await expect(section).toBeVisible();
  await expect(page.locator('main #further-reading')).toHaveCount(0);
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  await expect(section.locator('li')).toHaveCount(8);
  expect(await section.locator('li > a').evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href))).toEqual(EXPECTED);
  for (const link of await section.locator('a[href^="https://doi.org/"]').all()) {
    const href = await link.getAttribute('href');
    await expect(link).toHaveText(`doi:${href!.replace('https://doi.org/', '')}`);
  }

  await page.getByRole('tab', { name: /Challenge/ }).click();
  await expect(section).toBeVisible();
});

test('the old reading address lands on Further reading, clear of the sticky top bar', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  for (const anchor of ['lecture-reading', 'further-reading']) {
    await page.goto('about:blank');
    await page.goto(`./#${anchor}`);
    await expect(page).toHaveURL(/#further-reading$/);
    const heading = page.locator('#further-reading-title');
    await expect(heading).toBeInViewport();
    const bar = await page.locator('.cl-topbar').evaluate((node) => node.getBoundingClientRect().bottom);
    expect(await heading.evaluate((node) => node.getBoundingClientRect().top)).toBeGreaterThanOrEqual(bar);
  }
});
