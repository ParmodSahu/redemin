import { expect, test } from '@playwright/test';
import { login } from './helpers';

test('no page scrolls sideways on a phone, and the menu works', async ({ page }) => {
  const check = async (url: string) => {
    await page.goto(url);
    await page.locator('h1').first().waitFor();
    const [content, view] = await page.evaluate(() => [document.documentElement.scrollWidth, window.innerWidth]);
    expect(content, url).toBeLessThanOrEqual(view!);
  };
  for (const url of [
    '/',
    '/shop',
    '/shop?view=list',
    '/product/eco-denim-laptop-bag',
    '/collections',
    '/our-story',
    '/sustainability',
    '/contact',
    '/checkout?buy=x',
    '/track-order',
    '/login',
    '/register',
  ])
    await check(url);
  await page.goto('/');
  await page.getByRole('button', { name: 'Open menu' }).click();
  await page.getByRole('dialog').getByRole('link', { name: 'Shop', exact: true }).click();
  await expect(page).toHaveURL(/\/shop$/);
  await page.getByRole('button', { name: 'Filters' }).click();
  await page
    .getByRole('dialog')
    .getByRole('checkbox', { name: /Pouches/ })
    .check();
  await page.getByRole('button', { name: 'Show 1 bag' }).click();
  await page.locator('article').getByRole('link', { name: 'Denim Cosmetic Pouch' }).click();
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().click();
  await expect(page.getByTestId('cart-link')).toHaveAccessibleName('Cart, 1 item');
  await check('/cart');
  await page.goto('/admin/login');
  await login(page, 'admin@example.com', 'an-admin-passphrase');
  await expect(page.getByRole('heading', { name: 'Dashboard' })).toBeVisible();
  for (const url of [
    '/admin',
    '/admin/orders',
    '/admin/products',
    '/admin/products/new',
    '/admin/content',
    '/admin/settings',
    '/admin/reports',
  ])
    await check(url);
});
