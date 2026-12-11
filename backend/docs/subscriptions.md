# Channel subscriptions

Each ProTube user owns a channel. An authenticated, active account can subscribe to
another active channel, including catalog channels. Self subscriptions return 400.
Only the session identity selects the subscriber; clients cannot act on another
subscriber's behalf.

## Storage and totals

Flyway V13 creates `channel_subscription` with a unique `(subscriber_id, channel_id)`
pair, foreign keys, a timestamp and a check against self subscriptions. Hard deletion
of either account cascades to its subscription rows. Soft removed subscribers do
not contribute to totals; soft removed channels do not appear in followed lists and
return 404 from channel/subscription reads and writes.

The legacy `users.subscribers` column stores the imported baseline only. The public
total is the baseline plus the number of local subscriptions from active accounts.
New accounts start at zero. Catalog refreshes update the baseline without changing
relationships. These totals combine demonstration data from different platforms;
they do not represent unique people across YouTube and ProTube.

Totals are calculated from persisted relationships rather than incrementing a
cached counter. Responses use 64-bit totals so adding local subscriptions to an
imported 32-bit maximum cannot overflow. Writes lock the target channel within the
transaction, making simultaneous retries idempotent. Lists fetch channel data and
aggregate local counts for the page in a batch.

## API

| Method and path | Authentication | Result |
| --- | --- | --- |
| `GET /api/users/{channelId}/subscription` | Optional | `{ subscribers, subscribedByCurrentUser }` |
| `PUT /api/users/{channelId}/subscription` | Required | Subscribe; return current state |
| `DELETE /api/users/{channelId}/subscription` | Required | Unsubscribe; return current state |
| `GET /api/users/me/subscriptions?page=0&size=20` | Required | `{ channels, page, size, totalElements, totalPages }` |

Repeated PUT and DELETE requests succeed without duplicating or decrementing
anything twice. Anonymous writes and private subscription lists return 401.
Unknown or removed targets return 404, malformed UUIDs return 400. Pagination
requires `page >= 0` and `1 <= size <= 100`; out of range pages return an empty
`channels` array while retaining total metadata. Lists contain only public channel
DTOs and are ordered by subscription date descending, then UUID descending.

The existing public and private user DTOs return the same combined subscriber total.
The interactive API reference at `/docs` documents the contracts.

## User interface

The channel and video pages share the Subscribe/Subscribed button. Guest clicks
start login, the own channel hides the button, and pending operations disable it.
Failures preserve the previous state and allow retrying. Changing account or
channel discards stale responses. Successful responses update the visible count.

The account menu links to `/subscriptions`, with paginated channel cards, loading,
empty, guest and error states. Spring forwards both `/subscriptions` and
`/channels/{channelId}` to React for direct links and refreshes.

## Verification

- Backend: `mvn -f backend/pom.xml verify` (Java 21 and Maven required).
- Frontend: `cd frontend` and `npm test -- --runInBand`, `npm run build`, `npm run lint`.
- Browser flow: `npm run test:e2e -- subscriptions.spec.ts` from `frontend`.

The browser flow mocks only the API and exercises the real UI, including navigation,
reloads, subscribing, unsubscribing and mobile dark mode. To use an existing frontend
server instead of the Docker stack, run Playwright directly with
`PLAYWRIGHT_BASE_URL` set to its origin. `PLAYWRIGHT_CHANNEL` optionally selects an
installed browser such as `msedge` or `chrome`.

Backend integration tests cover persisted state, ownership, pagination, hidden
accounts, privacy, imported baselines, catalog restarts and concurrent requests.
The migration test verifies uniqueness, self checks, foreign keys and delete cascades.
Frontend tests additionally cover login, retries, pending operations and responses
that arrive after account or channel changes.
