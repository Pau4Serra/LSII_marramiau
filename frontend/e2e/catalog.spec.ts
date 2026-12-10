import { expect, test } from '@playwright/test';

const blueTitle = 'E2E Blue Tutorial';
const redTitle = 'E2E Red Concert';

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByRole('heading', { name: blueTitle, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: redTitle, exact: true })).toBeVisible();
});

test('loads the seeded catalog and real thumbnails', async ({ page }) => {
  await expect(page.getByRole('button', { name: 'Log in', exact: true })).toBeVisible();
  for (const title of [blueTitle, redTitle]) {
    const thumbnail = page.getByRole('img', { name: title, exact: true });
    await expect(thumbnail).toBeVisible();
    await expect.poll(() => thumbnail.evaluate((image: HTMLImageElement) => image.naturalWidth)).toBeGreaterThan(0);
  }
});

test('searches and recovers from an empty result', async ({ page }) => {
  const search = page.getByRole('textbox', { name: 'Search', exact: true });
  await search.fill('Blue Tutorial');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: redTitle, exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: blueTitle, exact: true })).toBeVisible();

  await search.fill('no-such-e2e-video');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: blueTitle, exact: true })).toHaveCount(0);
  await expect(page.getByText('no-such-e2e-video', { exact: false })).toBeVisible();

  await search.fill('');
  await search.press('Enter');
  await expect(page.getByRole('heading', { name: blueTitle, exact: true })).toBeVisible();
  await expect(page.getByRole('heading', { name: redTitle, exact: true })).toBeVisible();
});

test('filters by category and clears the selected filter', async ({ page }) => {
  const education = page.getByRole('button', { name: 'Education', exact: true });
  await education.click();
  await expect(education).toHaveAttribute('aria-pressed', 'true');
  await expect(page.getByRole('heading', { name: redTitle, exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', { name: blueTitle, exact: true })).toBeVisible();
  await education.click();
  await expect(education).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByRole('heading', { name: redTitle, exact: true })).toBeVisible();
});

test('opens, plays and reloads a video with its imported comments', async ({ page }) => {
  await page.getByRole('heading', { name: blueTitle, exact: true }).click();
  await expect(page).toHaveURL(/\/videos\/[0-9a-f-]+$/);
  await expect(page.getByRole('heading', { name: blueTitle, exact: true })).toBeVisible();
  await expect(page.getByText('This fixture comment came from PostgreSQL.', { exact: true })).toBeVisible();
  const player = page.locator('video');
  await expect(player).toBeVisible();
  await player.evaluate(async (video: HTMLVideoElement) => {
    video.muted = true;
    await video.play();
  });
  await expect.poll(() => player.evaluate((video: HTMLVideoElement) => video.currentTime)).toBeGreaterThan(0);
  await page.reload();
  await expect(page.getByRole('heading', { name: blueTitle, exact: true })).toBeVisible();
  await expect(page.getByText('This fixture comment came from PostgreSQL.', { exact: true })).toBeVisible();
});

test('shows an unavailable video rather than a broken detail page', async ({ page }) => {
  await page.goto('/videos/00000000-0000-0000-0000-000000000000');
  await expect(page.getByText('Video not found or unavailable.', { exact: true })).toBeVisible();
  await expect(page.locator('video')).toHaveCount(0);
});

test('requires login before submitting an upload', async ({ page, request }) => {
  await page.goto('/upload');
  await expect(page.getByText('Log in to upload videos.', { exact: true })).toBeVisible();
  const catalogResponse = await request.get('/api/videos');
  expect(catalogResponse.ok()).toBeTruthy();
  const catalog: { title: string; videoUrl: string }[] = await catalogResponse.json();
  const fixture = catalog.find((video) => video.title === blueTitle);
  expect(fixture).toBeDefined();
  const media = await request.get(fixture!.videoUrl);
  expect(media.ok()).toBeTruthy();
  await page.getByLabel('Choose a video file', { exact: true }).setInputFiles({
    name: 'anonymous.mp4',
    mimeType: 'video/mp4',
    buffer: await media.body(),
  });
  await page.getByRole('textbox', { name: 'Video title', exact: true }).fill('Anonymous upload attempt');
  await page.getByRole('textbox', { name: 'Description', exact: true }).fill('This upload must not be submitted.');
  await expect(page.locator('img[alt="Video thumbnail preview"]')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Upload video', exact: true })).toBeDisabled();
});
