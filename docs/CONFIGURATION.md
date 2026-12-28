# Configuration

Business settings (brand, content, shipping, tax, payment options) are edited in the admin panel. Secrets and addresses are environment variables, listed in `.env.example`. The API refuses to start if one is missing or unsafe, and says which.

| Variable | Needed | Notes |
| --- | --- | --- |
| `NODE_ENV` | Yes | `production` on the server |
| `APP_URL` | Yes | Public website address, no trailing slash. Must be `https` in production |
| `API_URL` | Website | Address of the API. Read when the website is **built**, so rebuild after changing it |
| `DATABASE_URL` | API | `mysql://user:password@host:3306/database`. Write special characters in the password as codes (`@` is `%40`, `/` is `%2F`). For a database reached over the internet add `?sslaccept=strict` |
| `DIRECT_DATABASE_URL` | If pooled | Unpooled address for migrations and backups |
| `JWT_SECRET` | API | 32+ characters. Changing it signs everyone out |
| `ENCRYPTION_KEY` | API | 64 hex characters. Changing it breaks administrators' two-factor codes |
| `TRUST_PROXY` | API | Number of proxies in front of the API: 1 locally, usually 2 for Vercel to Railway or Render. If it is wrong, rate limits treat all visitors as one, or can be dodged |
| `CORS_ORIGINS` | No | Only if another website calls the API from a browser |
| `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET` | Online payment | Razorpay Dashboard, API keys. Use `rzp_test_` until launch |
| `RAZORPAY_WEBHOOK_SECRET` | Online payment | A long random string you also type into the webhook form |
| `CLOUDINARY_*` | Production | Cloudinary Dashboard, API keys |
| `SMTP_*`, `MAIL_FROM` | Production | Any SMTP provider. Verify your sending domain (SPF and DKIM) |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | No | OAuth web client. Redirect address: `APP_URL/api/auth/google/callback` |
| `SHIPROCKET_*` | No | Shiprocket API user and your pickup PIN code |

## Razorpay webhook

Create a webhook for `https://YOUR-API-DOMAIN/api/webhooks/razorpay` (the API address, not the website) with these events:

`payment.authorized`, `payment.captured`, `payment.failed`, `order.paid`, `refund.processed`, `refund.failed`

To try it locally, expose port 4000 with a tunnel such as ngrok.

## How payments stay correct

1. The API prices the order from the database and takes stock in one transaction. If the total differs from what the customer saw, it stops and shows the new one.
2. The API creates the Razorpay order. Retries reuse the same one, and Razorpay accepts only one payment for it.
3. When the window closes, the API checks the signature **and** asks Razorpay for the payment. A browser message alone never marks an order as paid.
4. Webhooks do the same job independently, so a closed browser does not lose a payment. Each event is processed once.
5. Unpaid orders release their stock after the reservation time (30 minutes by default), after one last check with Razorpay. A payment that arrives later restores the order if the stock is still there, and otherwise queues a refund.
6. Refunds are created, then processed as a separate step, with an idempotency key so a retry cannot pay twice.

If the same order is somehow paid twice, or an amount does not match, the event is stored in `payment_events` with an error and logged as "needs attention". Review those rows weekly.

## Tax

Seeded as 5% GST included in prices, HSN 4202. **This is a placeholder.** Confirm the rate, HSN code and invoice format with your accountant. Add your GSTIN and state under Website content, Brand: invoices then show CGST and SGST for sales inside your state and IGST outside it. Credit notes are not generated.
