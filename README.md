# ReDenim

An online shop for bags made from reused jeans. Next.js storefront and admin panel, Express API, MySQL.

| Folder | What is in it |
| --- | --- |
| `frontend/` | Next.js website, customer account and `/admin` |
| `backend/` | Express API: `routes`, `controllers`, `services`, `middleware`, `validation`, `lib` (outside services) |
| `database/` | Prisma schema, migrations, demo data, admin creation |
| `tests/` | `unit`, `integration` (real MySQL) and `e2e` (real browser) |
| `docs/` | [API](docs/API.md), [Configuration](docs/CONFIGURATION.md), [Testing](docs/TESTING.md), [Deployment and launch checklist](docs/DEPLOYMENT.md) |

## Run it on your computer

You need **Node.js 22.12 or newer** and **MySQL 8.0.16 or newer** (8.4 LTS recommended). MariaDB is not supported.

### 1. Create the database

**Windows.** Install MySQL Community Server from [dev.mysql.com](https://dev.mysql.com/downloads/mysql/) and remember the root password you choose. Open **MySQL Command Line Client** from the Start menu, enter that password, then paste the SQL below.
**Linux (Ubuntu or Debian).** Run `sudo apt install mysql-server`, then `sudo mysql`, then paste the SQL below.

```sql
CREATE USER 'redenim'@'localhost' IDENTIFIED BY 'redenim';
CREATE DATABASE redenim CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
CREATE DATABASE redenim_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
GRANT ALL PRIVILEGES ON redenim.* TO 'redenim'@'localhost';
GRANT ALL PRIVILEGES ON redenim_test.* TO 'redenim'@'localhost';
```

XAMPP and WAMP often ship MariaDB rather than MySQL, and may already use port 3306. Install MySQL itself, or use Docker below.

### 2. Install and start

The same commands work in PowerShell and in a Linux terminal, from the project folder:

```
npm ci
npm run setup
npm run db:generate
npm run db:migrate
npm run db:seed
npm run admin:create
npm run dev
```

- Website: http://localhost:3000
- Admin panel: http://localhost:3000/admin, with the email and password you typed at `admin:create`
- API: http://localhost:4000/api/health

If PowerShell refuses to run `npm`, use `npm.cmd` or run `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned` once.

### Or use Docker

```
npm run setup
docker compose up --build
docker compose exec api npm run admin:create
```

No local Node.js? Copy `.env.example` to `.env` and fill in `JWT_SECRET` and `ENCRYPTION_KEY` by hand instead of running `npm run setup`.

## What works before you add any keys

| Service | Without keys |
| --- | --- |
| Razorpay | Online payment is shown as unavailable. Cash on delivery works. |
| Email | Messages, including sign-up links, are saved as HTML files in `backend/.outbox`. With Docker: `docker compose exec api ls backend/.outbox` |
| Cloudinary | Uploaded images are saved in `backend/uploads`. Development only. |
| Google, Shiprocket | Hidden. |

Add keys to `.env` and restart. See [Configuration](docs/CONFIGURATION.md).

## Demo content

The 12 seeded bags, their prices and their stock are samples. Each has a `DEMO-` SKU, a "Sample" badge, and is kept out of search engines. The pictures are illustrations, not photographs. With live Razorpay keys, sample products cannot be bought. Remove them with `npm run db:clear-demo`.

## Everyday commands

| Command | Does |
| --- | --- |
| `npm run dev` | Starts the API and website, reloading on changes |
| `npm run build` | Production build of both |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | Browser tests |
| `npm run db:migrate:dev -- --name change` | Creates a migration after you edit `database/schema.prisma` |
| `npm run db:backup` | Saves a database backup |
| `npm run format` | Formats the code |

`db:migrate:dev` builds a temporary database to check your change. Allow that on your own computer only: `GRANT CREATE, ALTER, DROP, INDEX, REFERENCES, SELECT, INSERT, UPDATE, DELETE ON *.* TO 'redenim'@'localhost';`

## Moving from the earlier PostgreSQL version

Use this folder in place of the old one and create a new MySQL database as above. If you keep your old `.env`, change `DATABASE_URL` to `mysql://redenim:redenim@localhost:3306/redenim`. Orders, customers and products entered in the PostgreSQL version are not copied across.
