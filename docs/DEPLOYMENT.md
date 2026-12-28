# Deployment

The website runs on Vercel, the API on Railway or Render, with managed MySQL and Cloudinary. Visitors only ever talk to the website: it passes `/api` on to the API, so login cookies stay on your own domain.

## 1. Database

Create a managed MySQL 8 database in the same region as the API, with automatic daily backups switched on. Railway offers MySQL next to the API; Render does not, so pair Render with a provider such as Aiven, DigitalOcean or AWS RDS. The provider must support foreign keys.

- Use the `utf8mb4` character set.
- Give the shop its own user with rights on its own database only, not the root user.
- Over a public network, add `?sslaccept=strict` to `DATABASE_URL`. This needs a certificate from a public authority. If your provider uses its own, connect over its private network instead.
- Allow at least 10 connections for each copy of the API.

## 2. API (Railway or Render)

Connect the GitHub repository. Leave the root directory as the **repository root**.

| Setting | Value |
| --- | --- |
| Build command | `npm ci --include=dev && npm run db:generate && npm run build -w backend` |
| Before deploy | `npm run db:migrate` |
| Start command | `npm run start -w backend` |
| Health check | `/api/health` |

Or point the service at the `Dockerfile` with target `api`. Set the API variables from [Configuration](CONFIGURATION.md). Then open a shell on the service once and run `npm run admin:create`.

Do not run `db:seed` on the live database unless you want the demo products. It also creates the categories, so if you do, follow it with `npm run db:clear-demo`, and delete the `WELCOME10` coupon if you do not want it.

## 3. Website (Vercel)

Import the same repository. Set **Root directory** to `frontend` and keep "Include files outside the root directory" on. Set `API_URL` to the API address and `APP_URL` to your public address, then deploy. Add your domain, and use it for `APP_URL` in both places.

## 4. Connect services

Set the Razorpay webhook, the Google redirect address and your email domain records as described in [Configuration](CONFIGURATION.md).

## Backups and recovery

- Rely on your provider's automatic backups, and also run `npm run db:backup` weekly to a different place. The file holds customer data: encrypt it.
- `db:backup` needs `mysqldump` from MySQL 8 on your PATH.
- To restore, create an empty database, run `mysql --host=HOST --user=USER --password --default-character-set=utf8mb4 --execute="source backups/FILE.sql" DATABASE`, then point `DATABASE_URL` at it.
- Practise a restore before launch and every few months.
- After a restore, compare recent payments with the Razorpay dashboard: anything paid after the backup needs entering again.

## Launch checklist

**Business**
- [ ] Demo products removed; real products, photographs, prices and stock added
- [ ] Homepage image and Instagram gallery replaced with your own photographs
- [ ] Brand, legal name, address, phone, GSTIN and state filled in
- [ ] Tax rate, HSN code and invoice checked by an accountant
- [ ] Privacy, terms, shipping and return policies reviewed by a professional, and the word DRAFT removed
- [ ] Story, materials, packaging and care text checked for accuracy
- [ ] Impact figures only where you hold records
- [ ] Shipping charges, PIN code rules, COD limit and return window set

**Payments**
- [ ] Razorpay account activated (KYC complete)
- [ ] The five manual checks in [Testing](TESTING.md) done with test keys
- [ ] Live keys and a live webhook with a new secret set
- [ ] One small real purchase and refund completed

**Security**
- [ ] `NODE_ENV=production`, new `JWT_SECRET` and `ENCRYPTION_KEY`, HTTPS on both services
- [ ] Two-factor authentication on for every administrator
- [ ] `TRUST_PROXY` confirmed: the activity log should show your own IP address
- [ ] Database reachable only by the API
- [ ] `npm audit` reviewed, and a security test by someone who did not build the site
- [ ] Email domain verified, and messages not landing in spam

**Operations**
- [ ] Backup restored successfully once
- [ ] Uptime check on `/api/health`, and alerts on API log lines containing `needs attention` or `[error]`
- [ ] Sitemap submitted to Google Search Console
- [ ] Main pages tried on a real phone, with a keyboard only, and with a screen reader

## Scaling notes

The API can run as several copies: background jobs lock what they touch. Rate limits are counted per copy; for strict shared limits, add a Redis store to `express-rate-limit`.
