import { expect, type Page } from '@playwright/test';
import { readdirSync, readFileSync } from 'node:fs';

/** Replaces only Razorpay's window. Our own server still verifies the signature and checks the payment. */
export async function stubRazorpay(page: Page, outcome: 'captured' | 'failed' | 'dismiss') {
  const state = { outcome };
  await page.exposeFunction('__pay', async (order: string) =>
    state.outcome === 'dismiss'
      ? null
      : {
          failed: state.outcome === 'failed',
          ...(await (await fetch(`http://127.0.0.1:4598/test/pay/${order}/${state.outcome}`)).json()),
        },
  );
  await page.route('https://checkout.razorpay.com/v1/checkout.js', (r) =>
    r.fulfill({
      contentType: 'application/javascript',
      body: `window.Razorpay = class { constructor(o) { this.o = o; } async open() { const r = await window.__pay(this.o.order_id); if (!r || r.failed) this.o.modal.ondismiss(); else this.o.handler(r); } };`,
    }),
  );
  return state;
}
export async function fillCheckout(page: Page, email: string) {
  await page.getByLabel('Full name').fill('Asha Rao');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Mobile number').fill('98765 43210');
  await page.getByRole('button', { name: 'Continue to address' }).click();
  await page.getByLabel('House or flat number').fill('12');
  await page.getByLabel('Street or area').fill('MG Road');
  await page.getByLabel('PIN code').fill('560001');
  await page.getByLabel('City').fill('Bengaluru');
  await page.getByLabel('State').selectOption('Karnataka');
  await page.getByRole('button', { name: 'Continue to summary' }).click();
  await expect(page.getByText('Estimated delivery')).toBeVisible();
  await page.getByRole('button', { name: 'Continue to payment' }).click();
}
export function mailLink(to: string, page: string) {
  const mail = readdirSync('backend/.outbox')
    .sort()
    .map((f) => readFileSync(`backend/.outbox/${f}`, 'utf8'))
    .filter((m) => m.includes(`to: ${to} `) && m.includes(page))
    .at(-1)!;
  return mail.match(new RegExp(`http://localhost:3100(/${page}\\?token=[\\w-]+)`))![1]!;
}
export async function login(page: Page, email: string, password: string) {
  await page.getByLabel('Email').fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Log in', exact: true }).click();
}
/** Fails the test if the page logs an error, a blocked script or a crash. */
export function watch(page: Page) {
  const problems: string[] = [];
  page.on('pageerror', (e) => problems.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/status of 4\d\d/.test(m.text())) problems.push(m.text());
  });
  return problems;
}
