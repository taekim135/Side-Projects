# BankSSun — Backend

A full-stack banking simulation backend: JWT auth, multi-account management, and
atomic money movement (deposit / withdraw / transfer). Node.js + Express 5 +
PostgreSQL + Prisma.

> This README is the "pick it back up after a break" refresher: how to start the
> servers and how to test every endpoint in Postman, in order.

---

## 1. Prerequisites

| Thing | What / why |
|---|---|
| Node.js | Runtime (project uses Express 5, Prisma 6). |
| PostgreSQL | Running locally. This project uses **Postgres.app on port `5500`**. |
| DBeaver / Prisma Studio | To eyeball the DB (optional but handy). |
| Postman | To hit the API. |

Two databases are used:
- `Banking` — development (what the app and Prisma Studio use)
- `BankingTest` — intended for the test suite, but **not wired up yet** (see section 6)

---

## 2. First-time / after-a-break setup

From the `Back/` folder:

```bash
# 1. install deps
npm install

# 2. make sure Postgres.app is RUNNING (menu-bar elephant = Running)

# 3. apply migrations to the dev DB (creates tables + the balance>=0 check)
npx prisma migrate dev

# 4. confirm migration history is clean
npx prisma migrate status

# 5. (optional) open the DB visually
npx prisma studio
```

If `migrate status` complains about a modified/After-applied migration, do NOT
hand-edit files in `prisma/migrations/`. For throwaway dev data,
`npx prisma migrate reset` recreates the DB clean (wipes data — fine in dev).

---

## 3. Running the server

```bash
# dev (auto-reload via nodemon)
npm run dev

# production-style
npm start
```

Server starts on `http://localhost:<PORT>` (PORT comes from `.env`).
Health check: `GET http://localhost:<PORT>/health` → `{ "status": "OK" }`.

---

## 4. Environment variables (.env)

`.env` lives in `Back/` and is **git-ignored** — never commit real values.
Keys the app reads (fill with your own values locally):

| Key | Purpose |
|---|---|
| `DATABASE_URL` | Dev DB connection — `postgresql://<user>@localhost:5500/Banking?schema=public` |
| `TEST_DATABASE_URL` | Test DB — `...localhost:5500/BankingTest?schema=public` |
| `PORT` | Port the server listens on |
| `JWT_SECRET` | Signs access tokens |
| `JWT_EXPIRE` | Access token lifetime (e.g. `15m`) |
| `JWT_REFRESH` | Signs refresh tokens |
| `JWT_REFRESH_EXPIRE` | Refresh token lifetime (e.g. `7d`) |
| `SALT` | bcrypt salt rounds (integer, e.g. `10`) |
| `TEST_EMAIL` / `TEST_FULLNAME` / `TEST_PW` | Seed values used by the test suite |

A `.env.example` with these keys (no values) is safe to commit; the real `.env` is not.

---

## 5. Testing in Postman — do it in this order

All money/account routes are **private**: they need a valid JWT in the
`Authorization` header. So you always **register → login → copy token → use it**.

### Base URL
Set a Postman variable `base_url` = `http://localhost:<PORT>` and use `{{base_url}}`.

### Step 1 — Register  (public)
`POST {{base_url}}/api/auth/register`
Body (raw / JSON):
```json
{
  "email": "test@example.com",
  "password": "password123",
  "confirmPW": "password123",
  "fullname": "Test User"
}
```
Note: registration validates email format, password ≥ 8 chars, and that
`confirmPW` matches `password`.

### Step 2 — Login  (public) → gives you the token
`POST {{base_url}}/api/auth/login`
```json
{ "email": "test@example.com", "password": "password123" }
```
The response contains the JWT access token. Copy it.

**Tip:** In Postman, on the login request's **Scripts → Post-response**, you can
auto-save the token so you never paste it by hand (adjust the field name to match
your login response shape):
```js
const body = pm.response.json();
pm.collectionVariables.set("token", body.token);
```

### Step 3 — Auth header for every private request
On each private request (accounts, transactions): **Authorization** tab →
Type **Bearer Token** → value `{{token}}`
(or Headers: `Authorization: Bearer {{token}}`).

### Step 4 — Accounts  (private)
```
POST {{base_url}}/api/accounts      body: { "accountType": "savings" }   # create
GET  {{base_url}}/api/accounts                                            # list mine
GET  {{base_url}}/api/accounts/:id                                        # one (known bug: currently fails)
```
Grab an `accountNumber` from the create/list response — the transaction routes
below use the **account number**, not the id.

### Step 5 — Transactions  (private)
```
POST {{base_url}}/api/transactions/deposit
    body: { "accountNum": "<accountNumber>", "amount": 5000 }

POST {{base_url}}/api/transactions/withdraw
    body: { "accountNum": "<accountNumber>", "amount": 100 }

POST {{base_url}}/api/transactions/transfer
    body: { "amount": 100, "fromAccountNum": "<from acct#>", "toAccountNum": "<to acct#>" }
```

### Failure cases worth testing
- `amount` of `0` or negative → rejected, no balance change, no transaction row.
- Withdraw / transfer more than the balance → rejected (app check **and** the DB
  `balanceCents >= 0` constraint as backstop).
- Deposit/withdraw into an account you don't own → rejected (ownership check).
- Transfer to the same account → rejected.

---

## 6. Running the automated tests

```bash
npm test          # runs src/tests/login.test.js
```
**Warning: do not run this yet.** The tests currently connect to `DATABASE_URL` (the
`Banking` dev DB), and they start by deleting every user. Point them at
`TEST_DATABASE_URL` first.

---

## 7. Endpoint reference

| Method | Endpoint | Auth | Purpose |
|---|---|---|---|
| POST | `/api/auth/register` | public | Create user |
| POST | `/api/auth/login` | public | Get JWT |
| GET | `/api/accounts` | private | List my accounts |
| POST | `/api/accounts` | private | Create account |
| GET | `/api/accounts/:id` | private | One account |
| POST | `/api/transactions/deposit` | private | Deposit |
| POST | `/api/transactions/withdraw` | private | Withdraw (rejects overdraft) |
| POST | `/api/transactions/transfer` | private | Atomic transfer between accounts |
| GET | `/health` | public | Health check |

---

## 8. Design notes (the "explain your decisions" bits)

- **Money is stored as `balanceCents` / `amountCents` (BigInt)** — integers, never
  floats, to avoid rounding errors. BigInt is serialized to a **string** at the JSON
  boundary (global `BigInt.prototype.toJSON` patch in `app.js`), so the frontend
  receives balances as strings.
- **Transfers are atomic** — both balance updates and the transaction row run inside
  `prisma.$transaction()`; if any step fails, all roll back (money is never created
  or destroyed).
- **Overdraft protection is layered** — the service checks balance before the
  transaction (clean error), and a DB `CHECK (balanceCents >= 0)` constraint is the
  backstop against races.
- **`request.user` (from auth middleware), not `request.body`, supplies the userId** —
  prevents a caller from spoofing another user's id.
- **Three-layer structure** — routes → controllers → services, consistently.

---

## 9. Status

- ✅ Auth (register, login, JWT middleware)
- ✅ Accounts (create, list, get one)
- ✅ Deposit, ✅ Withdraw
- ✅ Transfer — atomic, between accounts, overdraft-guarded
- 🔜 MFA, OAuth social login, audit logging (planned)
- 🔜 Docker, then AWS deployment (planned)
