# Screenroom — title-first country search (NOT DEPLOYED)

This is the development branch `feature/title-country-search`, based on production commit `3e3ca4440bdff9565e59bdc5effa131f0f4ecb85`.

**Do not merge into `gh-pages` or deploy the backend without a separate user request.** Neither the GitHub Pages website nor its production API has been updated for this change. `config.js` intentionally uses a local API instead of the production API, which does not have the new routes.

## User flow

1. Search for a film or series without choosing a viewing region.
2. Check the title, year and movie/series version. Search candidates do not imply streaming availability.
3. Open the exact title to scan supported viewing markets using its canonical JustWatch ID.
4. Results group platforms by subscription/free/ads or rental/purchase, with country-specific official links.
5. Choose a country in your own VPN, then open the relevant offer. The website does not change VPN, guarantee a provider will accept the VPN, or control Fire TV.

The top-right country selector is removed. IP lookup is optional and only runs when clicked; it never restricts title searches or availability scans. Netflix, Disney+ and Prime Video remain platform filters, with all platforms available in the offer view. Provider filters operate on the **offer matrix**, not the unverified title candidates. Genre, Others, ratings, saved lists and random picks remain available; genre filtering and random picks operate on the currently returned candidate pool.

## Run locally

Node.js 22+ is sufficient; no npm installation or API key is needed.

```sh
node dev-server.mjs
```

Open `http://127.0.0.1:3000`. The local server builds the worker, serves the frontend and proxies requests to the public data source. Outbound HTTPS to `apis.justwatch.com` is required. `PORT` can select another port.

```sh
node tests/genres-ratings.test.mjs
node tests/country-search.test.mjs
node backend/build.mjs
```

Optional read-only live verification (requires `curl`):

```sh
node scripts/check-live-country-search.mjs
```

## Coverage and uncertainty

- Country inventory: 129 links from the official JustWatch country selector, checked 2026-11-28. Website country code UK maps to API country code GB. `markets.js` and `backend/markets.js` intentionally contain the same inventory.
- Search candidates: up to 30 results per reference index (TW, US, JP), deduplicated by exact title ID. Search is not an exhaustive worldwide title inventory. Empty-query discovery interleaves popular and trending samples from TW, US, JP, KR and TH; it is not a global viewing chart.
- Metadata and age classifications use the Taiwan content record. This is independent of availability; no Taiwan viewing restriction is imposed. Existing saved classifications retain their recorded metadata country.
- A title scan covers all 129 listed markets in batches of at most 12 with at most three concurrent requests. Every batch carries the exact selected title ID.
- Each market is `listed`, `not_listed` or `failed`. Pending countries are tracked separately by the client. Missing fields, partial GraphQL errors, ID mismatches, failed batches and cancelled requests never become confirmed absence.
- `not_listed` means the source lists no recognized online subscription/free/ads/rent/buy offer for that title and market. It is not a claim of worldwide unavailability or a guarantee of source completeness.
- Partial results remain visible. Failed or unqueried markets can be resumed; a full refresh can be requested. Closing or changing title cancels the active scan and ignores late responses.
- Offer variants and monetization types remain separate. Amazon rental offers are not represented as included with Prime Video. Metadata and offers are escaped; executable URLs are rejected.
- Subtitle languages, account eligibility, VPN detection and current playback rights remain subject to the streaming provider.

## API additions

`GET /api/search?q=Friends` returns deduplicated candidate `items`, trend items, reference-market coverage and timestamp. No provider/viewing-country restriction is applied to candidate discovery.

`GET /api/availability?id=ts21698&countries=TW,JP,KR,TH` returns exact-ID country results and timestamps. ID and countries are validated against a bounded whitelist; batches above 12 are rejected.

The original `/api/catalog` route remains available for backward compatibility, but no old production deployment is changed by this branch. `backend/build.mjs` produces a standalone Worker ES module locally. No hosting project, deployment workflow, production branch or runtime setting is changed by running it.

## Set coverage

ALL imposes no genre predicate on the returned candidate or saved-list universe U. Named category predicates form a union C; Others is U minus C. Unknown, missing and otherwise unmatched tags remain in Others. C and Others are disjoint and together equal U. This guarantees classification coverage of the candidate set, not completeness of every streaming library.
