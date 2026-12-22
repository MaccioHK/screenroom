# Great Theatre / 大把戲

Production frontend: https://macciohk.github.io/screenroom/

Production API: https://screenroom-github-api.will-tony-ch-4601.chatgpt.site

This release promotes the approved private-test version. Prior public files are preserved on `v1.3-before-country-search`; the development branch and private test site remain separate.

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

Open `http://127.0.0.1:3000`. For fully local testing, temporarily set SCREENROOM_API_ORIGIN to an empty string in config.js. The local server builds the worker, serves the frontend and proxies requests to the public data source. Outbound HTTPS to `apis.justwatch.com` is required. `PORT` can select another port.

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

The original `/api/catalog` route remains available for backward compatibility, but no old production deployment is changed by this branch. `backend/build.mjs` produces a standalone Worker ES module locally. Running the local build script does not deploy anything.

## Set coverage

ALL imposes no genre predicate on the returned candidate or saved-list universe U. Named category predicates form a union C; Others is U minus C. Unknown, missing and otherwise unmatched tags remain in Others. C and Others are disjoint and together equal U. This guarantees classification coverage of the candidate set, not completeness of every streaming library.

## Series / franchise mode

One query displays two result groups: name-based candidate search and verified Series/related-work search. Series mode resolves a Wikidata media-franchise or film-series entity, follows explicit `P8345` (media franchise), `P179` (part of series), `P361` (part of) and `P527` (has part) links and checks the actual current claims. Inverse-search hits are discovery candidates only, not membership evidence. Actor, character, game, season and same-name matches are not admitted as franchise films/TV merely by their names.

A small, source-cited supplement registry covers verified gaps in the graph. Terminator Zero is attached to the Terminator root by Netflix's official statement that it belongs to that universe; the UI identifies this as an official-source supplement, not as a Wikidata claim. The registry is an additive correction mechanism, not a general text-similarity fallback.

Verified members remain visible even if no streaming metadata can be resolved. Wikidata member identities map to JustWatch records only by exact IMDb title IDs or exact TMDB movie/TV IDs plus media type. Names are used to retrieve candidates, never to accept them as the same work. Movie and TV TMDB namespaces stay separate. Metadata resolution uses TW/US/JP/HK reference indexes; lack of a match means unresolved, not unavailable.

The Series result group preserves the global genre and Movie/Drama selection and retains all verified members in its underlying set, including personally hidden ones. Filters can then be applied, and the header displays the total membership count and filtered count. Members sort by release/first-air year, not by fictional timeline; alternate continuities are not merged into a single asserted chronology. Paginated source results display a Load more control and a not-fully-loaded notice. Sources can be incomplete, so this is a source-evidenced list rather than a claim to exhaust every possible adaptation or future work.

The source client limits concurrency, caches successful public source responses in bounded memory and surfaces HTTP 429 with Retry-After. It never retries rate limits automatically, uses no hosting `caches.default`, and never substitutes fuzzy title results when relationship data fails.

API routes: `/api/series?q=Terminator`, `/api/series/members?id=Q620588&page=0`, `/api/series/resolve?id=Q620588&members=Q162255,Q94713` (up to 8 members per resolution batch).


### Sequel chains without a franchise entity

When no explicit media-franchise/film-series root is found, Series mode follows current Wikidata movie-to-movie `P155` (follows) and `P156` (followed by) claims in both directions, including inverse claims. Every endpoint must be an eligible film/TV work; text similarity, shared actors, general film-to-film `P144` adaptations, games and deprecated claims cannot bridge the graph. Connected components with at least two verified works are offered as **前後作系列**, distinct from a full franchise/universe. Any instalment can be the search entry point. The earliest known release anchors the resulting option.

This is a general graph fallback, not a hardcoded 逃學威龍 list. It covers its three films (1991/1992/1993) using the source's actual sequel links despite the lack of a separate franchise entity. Streaming metadata still requires exact external IDs; unresolved members are retained. Traversal is bounded to 8 rounds, 100 inspected entities and 50 inverse hits per round, reports partial coverage on any limit, and never claims that a sequel chain exhausts all franchise spin-offs. Successful complete components are cached in bounded memory for 15 minutes.


### TV spin-offs and reunion specials

For TV works without a franchise entity, the relationship graph also accepts current `P4969` (derivative work) links from a verified TV series to an eligible film/TV work. A `P144` (based on) link is accepted only from an explicitly typed TV special (`Q1261214`) back to a verified TV series. Ordinary film adaptations, topical `P921` links and shared casts cannot create these edges. Both direct and inverse claims are discovered and then revalidated against the actual entities. These connected groups are labelled **相關影視作品**, distinct from sequel-only groups.

Friends resolves to Friends (1994), Joey (2004) and Friends: The Reunion (2021) through its real derivative-work and sequel claims. The reunion is marked **電視特備節目**, while its movie-type JustWatch identity and country-offer lookup remain intact. ALL displays both series and specials; the upstream movie index may put the special under Movie rather than Drama, which the UI explains. Unknown streaming metadata never removes a verified special. No Friends-specific membership list or name-matching exception is used.


### Hong Kong titles, ambiguity and reviewed source corrections

Series now selects an exact title before expanding its relationship graph. Multiple exact names show a title/year/type/country chooser; `/api/series?q=墮落天使&title=Q1353408` selects the 1995 Hong Kong film. The selected Q ID is fetched and validated. A known title with no verified group is shown as such, with a button to search that title's platforms. Saved-list tabs no longer swallow Series searches.

Bare TV-to-TV `P155`/`P156` edges are excluded because they can describe broadcast-slot replacements, not fictional continuity. TV derivatives/specials continue to use explicit `P4969` and restricted `P144` evidence.

`backend/series-relations.js` records reviewed, exact-identity source corrections where Wikidata lacks relationship edges. 賭神 links its core films and the two 賭俠 spin-offs with per-edge distributor/programme-guide/specialist references and distinct sequel, prequel and spin-off roles. 重慶森林 and 墮落天使 are labelled companion/creative-related works, explicitly **not formal sequels**, using Janus Films' account of their creative origin. These corrections are labelled external source statements, not invented Wikidata claims. The registry can be extended only with a cited relationship and exact member identities; shared cast/director or similar names are not evidence.

Title discovery and metadata mapping now include the HK index. Unresolved metadata receives a local-title retry, still requiring an exact IMDb or typed TMDB ID. This resolves 賭神2 through its Hong Kong record without confusing it with 賭俠 (also called God of Gamblers II). Reference-index discovery never implies country viewing availability.


## Unified two-group search

A single form submission now runs `/api/search` and `/api/series` concurrently and displays **按片名搜尋** followed by **Series／系列及相關作品** on the same page. There is no title/Series mode switch. The name catalogue and verified Series member set remain independent, so the same canonical title can appear in both groups without losing membership evidence or country-availability lookup. Default sorting follows source ordering for names and release/first-air year for Series. Rating/year sorts, genres, Movie/Drama and Lucky views apply to both groups. Saved lists remain a separate local view.

Each source has its own loading, error, empty and retry states. A slow/failed Series source cannot block name results; a failed name source cannot hide a verified Series. Selecting a same-name title, loading a Series page or resolving external metadata changes only the Series request lifecycle and keeps the name catalogue intact. New queries abort both previous lifecycles, and sequence guards reject late responses and metadata from an older selection.

Ordinary name results initially show 12 cards with an explicit full count and Show more control, so the Series group stays reachable on iPhone. Jump links scroll to either visible group; they do not switch search modes. Lucky draws remain capped at 60 per group. No-match Series states link to the already available name results rather than asking for a separate search.

The unified result layout shares the public API; language metadata is provided by the current backend. Verification includes asynchronous state/race/failure tests and live API-driven app-controller checks; it does not constitute an iPhone Safari browser test.


## Multilingual input and English display titles

Search accepts Unicode text without requiring a language selector. Name discovery uses TW/US/JP/HK/TH/KR reference indexes. Series identity lookup detects Thai, kana, Hangul and several other scripts and includes native Wikidata search languages with an English fallback; Han-only input checks Chinese, Japanese and English. Retrieved labels/aliases include Japanese, Thai and Korean alongside English and Chinese. Source coverage and aliases can still be incomplete; this is not a guarantee of every language or title.

`englishTitle` is now distinct from `originalTitle`. The API requests JustWatch's English (US/en) title on the exact same node and marks it with `englishTitleStatus` and `englishTitleSource`. The legacy `en` field remains compatible with original-title retrieval and is no longer used as the English display field. Series members can use a sourced Wikidata English label while unresolved, or retain it if exact-ID streaming metadata lacks English. Native-script original names are never relabelled as English, and missing English metadata is explicitly shown rather than invented. English-locale Latin release titles, including accented/romanized titles, and numeric titles are accepted.

Both result groups, same-name choices and detail views show the English line. Detail pages offer Copy English Title with a selectable-text fallback if the browser refuses clipboard access. Old saved canonical titles fetch English metadata by exact ID using `GET /api/titles/english?ids=tm144139,ts219660` (1–8 unique canonical IDs); unknown/mismatched IDs, missing labels and failed requests remain distinct. Enrichment preserves saved status, updates only title-language metadata, and does not reopen a stale detail or change country availability. Existing valid English metadata is retained when a later source response lacks it.

## Brand language

The displayed site name is Great Theatre for English preferences and 大把戲 for Chinese preferences, including regional zh-Hant/zh-Hans variants. A small synchronous head script reads `navigator.languages` followed by `navigator.language`, picks the first supported English/Chinese preference, and defaults to English for other languages. It also responds to the browser's languagechange event. Websites receive browser language preferences rather than unrestricted OS settings.

The document title, header/footer brand, application/Open Graph/Apple home-screen name and poster placeholder follow this choice. The head script sets the language before the branded body is parsed; CSS selects only the matching name. The Chinese interface retains its document language, while the English brand text is marked separately. This changes branding only; URLs, saved-list storage keys and the API are retained.

## Viewing order

The related-works group now includes a numbered viewing guide. The general fallback is release/first-air year, explicitly not a verified story chronology. Missing-year members remain visible separately; same-year ordering is marked unverified. Companion works are labelled as having no required sequel order. The guide follows genre/type/Lucky filtering while retaining numbers from the full loaded member set, independently of card rating/year sorts. Loading another member page can update that set; partial sources and pagination are identified.

Terminator's verified franchise/film-collection IDs select a source-cited editorial guide for its six theatrical films in release order: The Terminator, T2, T3, Salvation, Genisys, Dark Fate. TV/anime and T2-3D remain separately accessible and do not occupy those six positions. Collapsing branch notes explain the T3/Salvation continuation, the direct T2-to-Dark-Fate continuation and Genisys' reset. These are distinct continuities, not one asserted story timeline. Editorial steps missing from the loaded source are retained as labelled, non-interactive placeholders; existing verified members continue to open their exact title detail, including explicit unresolved streaming status. Guidance never creates playback offers, changes saved lists, or matches a franchise by fuzzy title.

## Season availability and official verification

Show details independently load `GET /api/seasons?id=ts…` and offer a season selector alongside the original whole-show lookup. Selecting a season uses `GET /api/availability/season?id=ts…&season=tss…&countries=TW,HK`; the source's exact season ID and parent show ID must both match. Movies never request season metadata. Season-zero specials and incomplete catalogues are handled explicitly; errors can be retried without asserting that only one season exists.

Whole-show and season results use separate in-memory caches and independent country batches. Switching seasons stops the active scan, ignores late results, and preserves other scopes for returning to them. Source `listed`, `not_listed`, `failed` and pending states remain distinct; an empty season listing is shown as unconfirmed availability, never proof that the official platform cannot play it. Refresh bypasses the existing selected-scope results. Local saved-list keys and film identities remain unchanged.

The HBO Max filter includes direct-service HBO Max/Max names while retaining separately billed Amazon Channels as distinct services. For shows, an official verification section retains trusted exact-show/episode links observed at show level, with an explicit warning that these do not verify the selected season and can open a first-season episode. If there is no sourced HBO entry, the clearly labelled HBO Max homepage remains available for manual searching by the English title. Only HTTPS links on known provider domains are accepted here; no guessed title links or screenshot-derived offers are published as verified availability. This is a transparent fallback for third-party delays, not a claim to have queried a visitor's logged-in HBO account.

Verification includes source/parent-ID failures, season-specific positive/empty rows, stale response cancellation, retries, filters and real Signal season 1/2 source responses in Taiwan, Hong Kong, Singapore and Thailand. `tests/live-seasons-check.json` records the bounded live observations. No iPhone Safari browser QA was available in the managed environment.

## Apple TV platform control

The main platform panel and title-detail dropdown both include Apple TV. One shared provider list drives the detail selector, while tests check that the shipped HTML panel contains the same choices and a visible, enabled Apple TV button. Selecting either control updates the shared filter and top-button pressed state.

The Apple TV filter accepts the direct subscription names Apple TV, Apple TV+ and Apple TV Plus, as well as Apple TV Store and legacy iTunes names. Results retain their original provider labels and subscription/rent/buy kinds. The default subscription mode hides rentals and purchases; selecting “包括租借／購買” reveals separate store rental and purchase groups. Apple TV Amazon Channel remains a separate service under All. Exact show and season identities, unresolved states and saved-list keys are retained.

Official verification accepts only trusted HTTPS Apple TV/iTunes domains, with a labelled Apple TV homepage fallback when no exact show entry exists. These entries do not claim that an unlisted season is available. The existing public API already returns the needed raw Apple provider names; this release requires only frontend publication.

Verification:

- `node tests/apple-tv.test.mjs`: shipped button and dropdown, click state, aliases, filters, modes, missing seasons and official links.
- `NODE_USE_ENV_PROXY=1 node scripts/check-apple-tv-live.mjs`: actual HTML control passed through the app click handler with live Severance (2022), its first season, and Terminator 2 subscription/store responses.
- `tests/live-apple-tv-check.json`: bounded live evidence including countries, provider names, kinds and example official URLs. This is controller/API verification, not browser or physical iPhone QA.

## Approved camera-and-clapboard icon

The site uses the approved GT camera/clapboard artwork blending high-contrast serif lettering with Art Deco inset lines. The exact approved 1254×1254 PNG is preserved in `icons/great-theatre-master.png`; its SHA-256 and source notes are recorded in `icons/source.json`. Other PNG/ICO assets are resized exports of that artwork, without a regenerated design.

The header and footer use the 128px export. Browsers receive 16px/32px PNG favicons and a 16px/32px/48px ICO; iPhone Add to Home Screen receives an opaque 180px Apple touch icon. English and Chinese manifests share one application identity and 192px/512px icons. The existing device-language branding selects the corresponding manifest name. Display mode remains browser-based. An existing iPhone Home Screen shortcut can retain its cached old icon; add the site again in Safari if needed.

Run `node scripts/check-brand-assets.mjs` to verify the approved master hash, image dimensions, ICO frames, page asset links, repository-relative manifest paths and seven language-selection/change cases. This verifies assets and language behaviour without claiming a physical iPhone browser test.
