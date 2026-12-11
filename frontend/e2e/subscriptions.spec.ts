import { expect, test } from '@playwright/test';

const baseURL = process.env.PLAYWRIGHT_BASE_URL ?? 'http://localhost:18080';
test.use({ channel: process.env.PLAYWRIGHT_CHANNEL, video: 'off' });

test('follows a channel, finds it in subscriptions and unsubscribes after revisiting', async ({ page }, testInfo) => {
  let subscribed = false;
  const channel = () => ({
    id: 'creator',
    channelName: 'Mar i muntanya',
    subscribers: 12 + Number(subscribed),
    pictureUrl: null,
  });
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    const headers = {
      'access-control-allow-origin': new URL(baseURL).origin,
      'access-control-allow-credentials': 'true',
    };
    const json = (body: unknown) =>
      route.fulfill({ contentType: 'application/json', headers, body: JSON.stringify(body) });
    if (path.endsWith('/startup/status')) return json({ ready: true });
    if (path.endsWith('/users/me'))
      return json({
        id: 'viewer',
        name: 'Pau',
        channelName: 'Canal de Pau',
        subscribers: 0,
        email: 'viewer@example.test',
      });
    if (path.endsWith('/users/creator/subscription')) {
      if (request.method() === 'PUT') subscribed = true;
      if (request.method() === 'DELETE') subscribed = false;
      return json({ subscribers: channel().subscribers, subscribedByCurrentUser: subscribed });
    }
    if (path.endsWith('/users/creator')) return json(channel());
    if (path.endsWith('/users/me/subscriptions'))
      return json({
        channels: subscribed ? [channel()] : [],
        page: 0,
        size: 20,
        totalElements: Number(subscribed),
        totalPages: Number(subscribed),
      });
    return json([]);
  });

  await page.goto(`${baseURL}/channels/creator`);
  await expect(page.getByRole('heading', { name: 'Mar i muntanya' })).toBeVisible();
  await page.getByRole('button', { name: 'Subscribe', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Subscribed', exact: true })).toBeVisible();
  await expect(page.getByText('13 subscribers · 0 videos')).toBeVisible();
  await page.screenshot({ path: testInfo.outputPath('channel-desktop.png'), fullPage: true });

  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Subscriptions', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'Subscriptions', exact: true })).toBeVisible();
  await expect(page.getByText('1 channel followed')).toBeVisible();
  await page.getByRole('button', { name: 'Enable dark mode' }).click();
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: testInfo.outputPath('subscriptions-mobile-dark.png'), fullPage: true });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);

  await page.getByRole('link', { name: /Mar i muntanya/ }).click();
  await expect(page.getByRole('button', { name: 'Subscribed', exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole('button', { name: 'Subscribed', exact: true }).click();
  await expect(page.getByText('12 subscribers · 0 videos')).toBeVisible();
  await page.getByRole('button', { name: 'Open account menu' }).click();
  await page.getByRole('menuitem', { name: 'Subscriptions', exact: true }).click();
  await expect(page.getByText(/You haven’t subscribed/)).toBeVisible();
  await page.reload();
  await expect(page.getByText(/You haven’t subscribed/)).toBeVisible();
});
