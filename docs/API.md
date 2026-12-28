# API

Base address: `/api` on the website (or the API host directly). JSON in and out. **Money is in paise**: `99900` is ₹999.

## Conventions

- **Sign-in** uses HttpOnly cookies set by `/auth/login`. The access token lasts 15 minutes; `POST /auth/refresh` renews it.
- **CSRF**: every `POST`, `PUT`, `PATCH` and `DELETE` needs an `x-csrf-token` header equal to the `rd_csrf` cookie. Get one from `GET /auth/csrf`.
- **Guests** open their own order with the `x-order-token` header, returned once when the order is created.
- **Lists** return `{ items, total, page, pages }`.
- **Errors**: `{ "error": { "code": "OUT_OF_STOCK", "message": "...", "fields": { "email": "..." } } }`

| Status | Meaning |
| --- | --- |
| 400, 422 | Problem with the request; `fields` names the inputs |
| 401, 403 | Not signed in, or not allowed |
| 404 | Not found, or not yours |
| 409 | The situation changed: `OUT_OF_STOCK`, `TOTAL_CHANGED`, `COUPON_INVALID`, `INVALID_STATUS` |
| 429 | Too many requests |
| 502, 503 | Payment provider unavailable or not set up |

## Accounts

| Method and path | Body |
| --- | --- |
| `GET /auth/csrf`, `GET /auth/session` | |
| `POST /auth/register` | `fullName, email, phone, password, confirmPassword, acceptTerms` |
| `POST /auth/verify-email` | `token` |
| `POST /auth/login` | `email, password, remember?, totp?, admin?`. Returns `TOTP_REQUIRED` if a code is needed |
| `POST /auth/refresh`, `POST /auth/logout` | |
| `POST /auth/forgot-password` | `email` |
| `POST /auth/reset-password` | `token, password, confirmPassword` |
| `POST /auth/change-password` | `currentPassword, password, confirmPassword` |
| `PUT /auth/profile` | `fullName, phone` |
| `GET /auth/google`, `GET /auth/google/callback` | Browser redirects |
| `POST /auth/two-factor/begin`, `/enable`, `/disable` | `code` (administrators) |

## Shop (public)

| Method and path | Notes |
| --- | --- |
| `GET /settings` | Brand, content and enabled features |
| `GET /products` | `q, category, colour, size` (comma lists), `minPrice, maxPrice, availability=in\|out, collection, featured, ids, sort=newest\|popular\|price_asc\|price_desc, page, limit` |
| `GET /products/filters` | Categories, colours, sizes, price range |
| `GET /products/:slug` | With related products |
| `GET /products/:id/reviews`, `GET /reviews/latest` | Approved reviews |
| `GET /collections`, `GET /sitemap` | |
| `GET /pincode/:pincode` | Delivery, COD and estimate |
| `POST /quote` | `items: [{ variantId, quantity }], couponCode?, pincode?, paymentMethod?`. Prices any cart; client prices are ignored |
| `POST /messages` | `type: CONTACT\|COMPLAINT\|DENIM_DONATION\|CUSTOM_BAG, name, email, phone?, subject?, message, details?` |
| `POST /newsletter`, `POST /newsletter/unsubscribe` | `email`; `token` |

## Customer (signed in)

| Method and path | Body |
| --- | --- |
| `GET /cart` | |
| `PUT /cart/items` | `variantId, quantity, mode: set\|add` (0 removes) |
| `PUT /cart/coupon` | `code` or `null` |
| `POST /cart/merge` | `items, couponCode?` |
| `GET /wishlist`, `PUT` and `DELETE /wishlist/:productId` | |
| `GET` and `POST /addresses`, `PUT` and `DELETE /addresses/:id` | |
| `GET /orders` | |
| `GET /reviews/mine`, `POST /products/:id/reviews` | `rating, title?, body`. Only after delivery |

## Orders (signed-in owner, or guest with `x-order-token`)

| Method and path | Notes |
| --- | --- |
| `POST /orders` | `fullName, email, phone, address, items, couponCode?, paymentMethod: RAZORPAY\|COD, expectedTotal, idempotencyKey`. Returns `orderNumber, guestToken, payment` |
| `GET /orders/:number`, `GET /orders/:number/invoice` | Details; PDF |
| `POST /orders/:number/pay` | Starts or retries payment |
| `POST /orders/:number/verify-payment` | `razorpayOrderId, razorpayPaymentId, signature` |
| `POST /orders/:number/check-payment` | Asks Razorpay for the current state |
| `POST /orders/:number/cancel` | `reason` |
| `POST /orders/:number/returns` | `reason, details?, items: [{ orderItemId, quantity }]` |
| `POST /orders/track` | Public: `orderNumber, email`. Never returns name, address or phone |

`POST /webhooks/razorpay` is for Razorpay only and needs a valid signature.

## Admin (administrators only, under `/admin`)

| Area | Paths |
| --- | --- |
| Dashboard | `GET /dashboard` |
| Products | `GET, POST /products`; `GET, PUT, PATCH, DELETE /products/:id`; `POST /uploads` (multipart `images`) |
| Groups | `GET, POST /categories` and `/collections`; `PUT, DELETE /…/:id` |
| Inventory | `GET /inventory?status=low\|out`; `PATCH /inventory/:variantId` with `delta, lowStockThreshold?, note?` |
| Orders | `GET /orders`; `GET /orders/:id`; `POST /orders/:id/status` with `status, courier?, trackingNumber?, trackingUrl?`; `POST /orders/:id/cancel`; `GET /orders/:id/invoice` |
| Returns | `GET /returns`; `PATCH /returns/:id` with `status, adminNote?, restock?` |
| Refunds | `POST /orders/:id/refunds` with `amount?, reason, returnRequestId?`; `GET /refunds`; `POST /refunds/:id/process` with `reference` for COD |
| Customers | `GET /customers`; `GET /customers/:id`; `PATCH /customers/:id` with `isActive` |
| Messages, reviews | `GET /messages`, `PATCH /messages/:id`; `GET /reviews`, `PATCH /reviews/:id` |
| Marketing | `GET, POST /coupons`; `PUT, DELETE /coupons/:id`; `GET /subscribers` (`format=csv`); `DELETE /subscribers/:id` |
| Settings | `GET /settings`; `PUT /settings/:key`; `GET, POST /service-areas`; `PUT, DELETE /service-areas/:id` |
| Reports | `GET /reports/:kind?from=YYYY-MM-DD&to=YYYY-MM-DD&group=day\|week\|month&format=json\|csv`, kinds `sales, revenue, inventory, customers, payments, tax` |
| Activity log | `GET /audit-logs` |
