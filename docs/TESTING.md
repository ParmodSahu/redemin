# Testing

```
npm test                 unit and integration
npm run test:unit
npm run test:integration
npx playwright install chromium     once
npm run test:e2e         browser tests, desktop and mobile
```

Integration and browser tests need MySQL and a database whose name contains `test` (default `redenim_test`; override with `TEST_DATABASE_URL`). **They erase it on every run.** Stop other copies of the browser tests first: they use ports 3100, 4100 and 4598.

| Requirement | Where |
| --- | --- |
| Registration, login, reset, lockout, session theft, Google linking | `integration/api.test.ts` "registration and sign-in", `e2e/shop.spec.ts` |
| Admin sign-in, two-factor, unauthorised access, CSRF, privacy between customers | "access control" |
| Product editing, uploads, search and filters | "catalogue", "admin products", e2e |
| Cart, coupons, limits under load | "cart and coupons" |
| Checkout, 40 simultaneous buyers for 5 bags, double clicks | "checkout" |
| Successful, failed, retried, duplicate, forged, late and mismatched payments; refunds | "Razorpay payments" |
| Tracking, returns, reviews | "fulfilment, tracking, returns and reviews" |
| Accented emails, long text, Indian scripts, simultaneous writes, dates in Indian time | `integration/mysql.test.ts` |
| Mobile layout | `e2e/mobile.spec.ts` |

`tests/fake-razorpay.ts` stands in for Razorpay's servers. It exists only in tests, and the API refuses a custom Razorpay address in production. Because it is a stand-in, **also run this by hand with real Razorpay test keys before launch**:

1. Pay by test UPI and by test card. Check the order, invoice and both emails.
2. Fail a payment, then retry it from the order page.
3. Pay, then close the browser before it returns. The webhook should still mark the order as paid.
4. Refund part of an order, then the rest.
5. In the Razorpay dashboard, resend a webhook. Nothing should change.
