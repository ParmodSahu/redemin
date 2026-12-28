import { expect, test } from '@playwright/test';
import sharp from 'sharp';
import { fillCheckout, login, mailLink, stubRazorpay, watch } from './helpers';

const customer = { email: 'e2e@example.com', password: 'a-customer-passphrase' };
let orderNumber = '';

test('every public page opens without errors', async ({ page }) => {
  const problems = watch(page);
  for (const url of [
    '/',
    '/shop',
    '/collections',
    '/collections/patchwork',
    '/product/vintage-patchwork-handbag',
    '/about',
    '/our-story',
    '/sustainability',
    '/contact',
    '/faq',
    '/wishlist',
    '/cart',
    '/checkout',
    '/login',
    '/register',
    '/forgot-password',
    '/track-order',
    '/privacy-policy',
    '/terms',
    '/shipping-policy',
    '/return-policy',
    '/donate-denim',
    '/custom-bag',
  ]) {
    const res = await page.goto(url);
    expect(res!.status(), url).toBe(200);
    await expect(page.locator('h1').first(), url).toBeVisible();
  }
  expect((await page.goto('/nothing-here'))!.status()).toBe(404);
  expect(problems).toEqual([]);
});

test('search, filters, sorting and views', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Search' }).click();
  await page.getByRole('searchbox').fill('laptop');
  await page.keyboard.press('Enter');
  await expect(page.getByRole('heading', { name: 'Eco Denim Laptop Bag' })).toBeVisible();
  await page.goto('/shop');
  await expect(page.getByText('12 bags')).toBeVisible();
  await page.getByRole('checkbox', { name: /Sling Bags/ }).check();
  await expect(page.getByText('2 bags')).toBeVisible();
  await page.getByRole('checkbox', { name: 'Black' }).check();
  await expect(page.getByText('1 bag', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Clear all' }).click();
  await page.getByLabel('Sort by').selectOption('price_asc');
  await expect(page.locator('article h3').first()).toHaveText('Denim Cosmetic Pouch');
  await page.getByLabel('Highest price in rupees').fill('500');
  await page.getByRole('button', { name: 'Apply price' }).click();
  await expect(page.getByText('2 bags')).toBeVisible();
  await page.getByRole('button', { name: 'List view' }).click();
  await expect(page).toHaveURL(/view=list/);
});

test('guest cart survives sign-up and sign-in', async ({ page }) => {
  const problems = watch(page);
  await page.goto('/product/classic-upcycled-denim-tote-bag');
  await page.getByText('Large', { exact: true }).click();
  await page.getByRole('button', { name: 'Increase quantity' }).click();
  await page.getByRole('button', { name: 'Add to Cart', exact: true }).first().click();
  await expect(page.getByTestId('cart-link')).toHaveAccessibleName('Cart, 2 items');
  await page
    .getByRole('button', { name: /Save Classic/ })
    .first()
    .click();
  await page.goto('/register');
  await page.getByLabel('Full name').fill('Asha Rao');
  await page.getByLabel('Email').fill(customer.email);
  await page.getByLabel('Mobile number').fill('9876543210');
  await page.getByLabel('Password', { exact: true }).fill(customer.password);
  await page.getByLabel('Confirm password').fill(customer.password);
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByText('Accept the terms to continue')).toBeVisible();
  await page.getByRole('checkbox').check();
  await page.getByRole('button', { name: 'Create account' }).click();
  await expect(page.getByRole('heading', { name: 'Check your email' })).toBeVisible();
  await page.goto(mailLink(customer.email, 'verify-email'));
  await expect(page.getByText('Your email is confirmed')).toBeVisible();
  expect(page.url()).not.toContain('token');
  await page.goto('/login?next=/cart');
  await login(page, customer.email, customer.password);
  await expect(page.getByRole('heading', { name: 'Shopping cart' })).toBeVisible();
  await expect(page.getByTestId('cart-link')).toHaveAccessibleName('Cart, 2 items');
  await expect(page.getByRole('link', { name: 'Wishlist, 1 saved' })).toBeVisible();
  await page.getByLabel('Coupon code').fill('welcome10');
  await page.getByRole('button', { name: 'Apply' }).click();
  await expect(page.getByText('Discount (WELCOME10)')).toBeVisible();
  await expect(page.getByTestId('total')).toHaveText('₹2,158.20');

  // Pay online: the window fails first, then succeeds on retry.
  const pay = await stubRazorpay(page, 'failed');
  await page.getByRole('link', { name: 'Proceed to checkout' }).click();
  await fillCheckout(page, customer.email);
  await page.getByRole('radio', { name: /Pay online/ }).check();
  await page.getByRole('button', { name: /^Pay ₹/ }).click();
  await expect(page.getByRole('heading', { name: 'Your order is waiting for payment' })).toBeVisible();
  pay.outcome = 'captured';
  await page.getByRole('button', { name: /^Pay ₹/ }).click();
  await expect(page.getByRole('heading', { name: 'Thank you. Your order is placed.' })).toBeVisible();
  orderNumber = (await page.getByTestId('order-number').textContent())!;
  await expect(page.getByTestId('cart-link')).toHaveAccessibleName('Cart, 0 items');
  const [file] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Download invoice' }).click(),
  ]);
  expect(file.suggestedFilename()).toMatch(/^INV-.*\.pdf$/);
  expect(problems).toEqual([]);
});

test('guest buys with cash on delivery, tracks and cancels', async ({ page }) => {
  await page.goto('/product/denim-cosmetic-pouch');
  await page.getByRole('button', { name: 'Buy Now' }).click();
  await fillCheckout(page, 'guest@example.com');
  await page.getByRole('radio', { name: /Cash on delivery/ }).check();
  await page.getByRole('button', { name: /Place order/ }).dblclick();
  await expect(page.getByRole('heading', { name: 'Thank you. Your order is placed.' })).toBeVisible();
  const number = (await page.getByTestId('order-number').textContent())!;
  await page.goto('/track-order');
  await page.getByLabel('Order number').fill(number);
  await page.getByLabel('Email').fill('guest@example.com');
  await page.getByRole('button', { name: 'Track', exact: true }).click();
  await expect(page.getByText('Courier details will appear here')).toBeVisible();
  await page.goto(`/order-confirmation/${number}`);
  await page.getByRole('button', { name: 'Cancel order' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Cancel order' }).click();
  await expect(page.getByRole('heading', { name: 'This order was cancelled' })).toBeVisible();
});

test('admin runs the shop and the customer sees the result', async ({ page, browser }) => {
  const problems = watch(page);
  await page.goto('/admin/orders');
  await expect(page.getByRole('heading', { name: 'Admin sign-in' })).toBeVisible();
  await login(page, 'admin@example.com', 'an-admin-passphrase');
  await expect(page.getByRole('heading', { name: 'Orders', exact: true })).toBeVisible();
  for (const [path, title] of [
    ['', 'Dashboard'],
    ['/products', 'Products'],
    ['/categories', 'Categories and collections'],
    ['/inventory', 'Inventory'],
    ['/returns', 'Returns and refunds'],
    ['/customers', 'Customers'],
    ['/messages', 'Messages and complaints'],
    ['/reviews', 'Reviews'],
    ['/coupons', 'Coupons'],
    ['/subscribers', 'Newsletter subscribers'],
    ['/content', 'Website content'],
    ['/settings', 'Shipping, tax and payments'],
    ['/reports', 'Reports'],
    ['/audit', 'Activity log'],
    ['/security', 'Security'],
  ]) {
    await page.goto(`/admin${path}`);
    await expect(page.getByRole('heading', { name: title!, exact: true, level: 1 })).toBeVisible();
  }

  // Fulfil the paid order.
  await page.goto('/admin/orders');
  await page.getByRole('link', { name: orderNumber }).click();
  await page.getByRole('button', { name: 'Confirm order' }).click();
  await page.getByRole('button', { name: 'Mark as packed' }).click();
  await page.getByRole('button', { name: 'Mark as shipped' }).click();
  await page.getByLabel('Courier').fill('Test Courier');
  await page.getByLabel('Tracking number').fill('TC-900');
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as shipped' }).click();
  await page.getByRole('button', { name: 'Mark as delivered' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as delivered' }).click();
  await expect(page.getByText('Order delivered.')).toBeVisible();

  // Add a product with an uploaded image and publish it.
  await page.goto('/admin/products/new');
  await page.getByLabel('Name', { exact: true }).fill('E2E Bucket Bag');
  await page.getByLabel('Description', { exact: true }).fill('A round bag made in a browser test.');
  await page.getByLabel('Category').selectOption('Handbags');
  await page.getByLabel('SKU').fill('E2E-1');
  await page.getByLabel('Colour', { exact: true }).fill('Indigo');
  await page.getByLabel('Original price').fill('1500');
  await page.getByLabel('Selling price').fill('1250.50');
  await page.getByLabel('Opening stock').fill('3');
  await page.getByLabel('Upload images').setInputFiles({
    name: 'bag.png',
    mimeType: 'image/png',
    buffer: await sharp({ create: { width: 400, height: 400, channels: 3, background: '#4f7299' } })
      .png()
      .toBuffer(),
  });
  await expect(page.getByLabel('Description for screen readers')).toBeVisible();
  await page.getByLabel('Status').selectOption('PUBLISHED');
  await page.getByRole('button', { name: 'Save product' }).click();
  await expect(page.getByText('Product saved.')).toBeVisible();

  // Edit website content.
  await page.goto('/admin/content');
  await page.getByRole('tab', { name: 'Promotional banner' }).click();
  await page.getByLabel('Visible').check();
  await page.getByLabel('Text').fill('Free repairs this month');
  await page.getByRole('button', { name: 'Save promotional banner' }).click();
  await expect(page.getByText('Saved. The website updates')).toBeVisible();
  await page.goto('/admin/reports');
  const [csv] = await Promise.all([
    page.waitForEvent('download'),
    page.getByRole('button', { name: 'Export CSV' }).click(),
  ]);
  expect(csv.suggestedFilename()).toMatch(/^sales-.*\.csv$/);
  expect(problems).toEqual([]);

  const other = await (await browser.newContext()).newPage();
  await expect(async () => {
    await other.goto('/product/e2e-bucket-bag');
    await expect(other.getByText('Free repairs this month')).toBeVisible({ timeout: 1500 });
  }).toPass({ timeout: 40_000 });
  await expect(other.getByText('₹1,250.50').first()).toBeVisible();
  await other.goto('/login');
  await login(other, customer.email, customer.password);
  await other.getByRole('link', { name: new RegExp(orderNumber) }).click();
  await other.getByRole('button', { name: 'Request a return' }).click();
  await other.getByRole('dialog').getByRole('button', { name: 'Request return' }).click();
  await expect(other.getByRole('heading', { name: /Return request/ })).toBeVisible();
  await other.goto('/account/reviews');
  await other.getByRole('button', { name: 'Write a review' }).click();
  await other.getByRole('radio', { name: '5 stars' }).check({ force: true });
  await other.getByLabel('Your review').fill('Holds a laptop and lunch with room to spare.');
  await other.getByRole('button', { name: 'Send review' }).click();
  await expect(other.getByText('Your review will appear once it has been checked')).toBeVisible();
  await other.goto('/admin');
  await expect(other.getByText('This area is for administrators')).toBeVisible();

  // Close the loop: receive the return and refund it through the payment provider.
  await page.goto('/admin/returns');
  await page.getByRole('button', { name: 'Approve' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Approve return' }).click();
  await page.getByRole('button', { name: 'Received', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Mark as received' }).click();
  await page.getByRole('button', { name: 'Create refund' }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Create refund' }).click();
  await page.getByRole('button', { name: 'Process refund' }).click();
  await page
    .getByRole('dialog')
    .getByRole('button', { name: /^Refund ₹/ })
    .click();
  await expect(page.getByText('Refund processed.')).toBeVisible();
});
