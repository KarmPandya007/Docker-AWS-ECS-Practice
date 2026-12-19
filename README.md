# Express, MongoDB, and Redis API

A small Express API that stores user records in MongoDB and uses Redis as an optional cache for paginated user lists.

## Requirements and setup

Use Node.js 22 or later and have MongoDB and Redis available. Copy `.env.example` to `.env` and set `JWT_SECRET` to a unique random value with at least 32 characters. Set `MONGO_URI` and `REDIS_URL` for your local services.

```bash
npm ci
npm run dev
```

The API listens on port 8000 by default. Liveness and readiness checks are available at `/health/live` and `/health/ready`. Redis is optional: MongoDB remains the source of truth and user list requests continue if Redis is unavailable.

## Create the first administrator

Public registration always assigns the `member` role. To create an administrator, set these values in your local environment (or `.env`) and run the seed command once:

```env
ADMIN_NAME=API Administrator
ADMIN_EMAIL=admin@example.com
ADMIN_PASSWORD=use-a-unique-password-at-least-12-characters
```

```bash
npm run seed:admin
```

The command refuses to change the role of an existing account. Do not commit `.env` or share the admin password.

## Docker Compose

Set `JWT_SECRET` in `.env`, then start the databases:

```bash
docker compose up -d mongo redis
```

To seed the first administrator from the host, set `MONGO_URI=mongodb://127.0.0.1:27017/express-redis-starter` and the `ADMIN_*` values in `.env`, then run `npm run seed:admin`. Start the API with:

```bash
docker compose up -d --build app
```

Compose uses the internal service names for the app's MongoDB and Redis connections. MongoDB data persists in a named volume. Redis contains disposable cache data.

## Routes and access

- `POST /api/v1/auth/register` and `POST /api/v1/auth/login` are public and rate limited.
- `POST /api/v1/auth/logout` tells the client to discard its stateless JWT.
- `GET /api/v1/users/:id` requires a JWT and permits the account owner or an admin.
- Listing, creating, updating, and deleting users require an admin JWT.
- `GET /api/v1/users?page=1&limit=20` returns a page; `limit` is capped at 100.

Send tokens in `Authorization: Bearer <token>`. `POST /api/v1/auth/change-password` changes the signed-in user’s password; existing JWTs remain valid until their one-day expiry. Send request IDs using `X-Request-ID` to correlate them in Morgan logs, or the server generates one. The auth rate limiter uses Redis across API instances, with a per-process fallback during Redis outages. Set `CORS_ORIGIN` to a comma-separated list of allowed browser origins. CORS is disabled when it is blank.

## System behavior and scaling notes

The API process is stateless apart from its local fallback rate-limit counters. Auth rate limits use atomic Redis increments so multiple API replicas share the normal limit; if Redis is unavailable, each replica falls back to local counters, which are weaker until Redis recovers. User-list caching and Redis are also optional. MongoDB is the system of record, and readiness checks actively ping it. Liveness only checks that the process is responding.

User list reads use bounded offset pagination. A compound `{ createdAt, _id }` index supports the stable ordering, but very deep page numbers still become slower because MongoDB skips prior records. If the collection grows large, replace page-number pagination with a cursor based on `createdAt` and `_id`. The `GET /health/ready` endpoint should be used for traffic readiness; `/health/live` is suitable for process liveness.

## How persistence and caching work

Mongoose defines and validates the user document in `models/User.js`. Controller functions call model helpers for database reads and writes; passwords are hashed with bcrypt before storage, and password fields are excluded from API responses.

For the admin-only user list, the controller builds a Redis key from the list version, page, and page size. A cache miss reads that page and its total count from MongoDB, then stores the result for 60 seconds. User creation, updates, and deletion increment the version key, so later requests use fresh cache keys. Old keys expire naturally. If Redis is down or a cache operation fails, the request falls back to MongoDB.


Run the unit tests with `npm test`. The current tests cover Mongoose schema defaults and validation; route authorization and database behavior still need integration tests against a disposable MongoDB instance.
