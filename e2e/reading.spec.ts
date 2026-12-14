import { expect, test } from '@playwright/test';

const EXPECTED = [
  'https://www.usenix.org/conference/usenixsecurity23/presentation/meijer',
  'https://doi.org/10.6028/NIST.FIPS.197-upd1',
  'https://eprint.iacr.org/2011/449',
  'https://eprint.iacr.org/2014/932',
  'https://doi.org/10.1007/978-3-642-10366-7_1',
] as const;

test('Further reading is visible outside main with pinned sources and matching DOI text', async ({ page }) => {
  await page.goto('.');
  const section = page.locator('#lecture-reading');
  await expect(section).toBeVisible();
  await expect(page.locator('main #lecture-reading')).toHaveCount(0);
  await expect(section.getByRole('heading', { name: 'Further reading' })).toBeVisible();
  await expect(section.locator('li')).toHaveCount(5);
  expect(await section.locator('li > a').evaluateAll((links) => links.map((link) => (link as HTMLAnchorElement).href))).toEqual(EXPECTED);
  for (const link of await section.locator('a[href^="https://doi.org/"]').all()) {
    const href = await link.getAttribute('href');
    await expect(link).toHaveText(`doi:${href!.replace('https://doi.org/', '')}`);
  }

  await page.getByRole('tab', { name: /Challenge/ }).click();
  await expect(section).toBeVisible();
});
