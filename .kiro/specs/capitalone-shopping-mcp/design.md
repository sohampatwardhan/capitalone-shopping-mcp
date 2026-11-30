# Design: Capital One Shopping MCP

## Goal

`@sohampatwardhan/capitalone-shopping-mcp` is an ESM MCP server (Node.js 20+) named `capitalone-shopping-mcp`. Stdio is the default. `--http` serves stateless Streamable HTTP on `127.0.0.1:3333`. Logs go to stderr.

The package is unofficial. It reads the public signed-out catalog and returns rates and coupons. It does not activate offers and it does not represent Capital One.

## Catalog

React Router single-fetch serves the directory and the store page as turbo-stream text (`text/x-script`, header `x-remix-response: yes`). No cookie is required.

| Document | Path | What we keep |
| --- | --- | --- |
| Directory page | `/s/all/{letter}.data` | `stores` (name + tld), `featuredStores`, `rewardsEngineData` |
| Store page | `/s/{tld}/coupon.data` | Site name, categories, rewards engine, coupons and deals, reward title |

`letter` is `a` through `z` or `0-9`. Featured stores and `rewardsEngineData` are repeated on every letter page, so `list_featured` reads letter `a` only. A name search reads every letter, then uses the memory cache. An exact domain search reads the letter for that domain's first character and stops when the domain matches.

`rewardsEngineData.rewards` is a map of domain to `{ exclusions, reward }` on a directory page, and a single reward object on a store page. `reward.amount` is basis points when `type` is `percentage` and US cents when `type` is `fixed`. Category rows use the same units for their own `type`. The directory card's `cashbackReward` string is a separate field and can lag the engine (Ancestry's card said 6% while the engine amount 750 was the 7.5% the page title showed).

Activation URLs under `redirects` point at `/api/v3/r` and embed reward JWTs. They are dropped before a tool result is built.

## Decoder

`decodeTurboStream` parses the buffered body. The first line is a flat JSON array. Object keys `_N` are indexes of the property name. Object values and array elements are indexes of the property value. Negative indexes are sentinels:

| Index | Value |
| --- | --- |
| -1 | Array hole (only inside an array) |
| -2 | NaN |
| -3 | -Infinity |
| -4 | -0 |
| -5 | null |
| -6 | Infinity |
| -7 | undefined |

Typed arrays use a string tag: `D` Date (epoch milliseconds, or `"invalid"`), `U` URL, `B` BigInt, `R` RegExp, `Y` Symbol.for, `S` Set, `M` Map, `E` Error, `N` null-prototype object, `P` Promise, `Z` previously hydrated index. Later lines `P{id}:{json}` and `E{id}:{json}` resolve or reject that promise. Deferred chunks append to the same value table, so their indexes stay absolute.

The decoder is recursive with a seen-set so shared objects and cycles work. Catalog nesting is shallow. The directory list is wide, not deep.

## Components

```
src/cli.ts                 stdio, or --http
src/http.ts                POST /mcp, GET /health
src/server.ts              createShoppingServer, clientFromEnv
src/version.ts             version from package.json, User-Agent
src/shopping/turbo-stream.ts
src/shopping/privacy.ts    final redaction pass
src/shopping/money.ts      basis points and cents
src/shopping/paths.ts      catalog URL allowlist
src/shopping/catalog.ts    pure projection from decoded JSON
src/shopping/client.ts     fetch, gate, cache, retries
src/shopping/gate.ts
src/shopping/cache.ts
src/mcp/tools.ts
scripts/smoke.ts           offline tools/list against dist/cli.js
```

`ShoppingClient` accepts an injected `fetch`, clock, and sleep so tests never open a socket. `assertCatalogPath` rejects any path outside the two documents above, including `/api/`. `redirect: "manual"`: one hop is followed only when the Location is another allowed catalog URL on the same origin.

## Tools

| Tool | Input | Result |
| --- | --- | --- |
| `search_stores` | `query`, optional `limit` (default 10, max 25), optional `letter` | Name, domain, public coupon URL, logo URL, featured flag, engine rate when the domain is featured |
| `get_store_offers` | `store` (domain, name, or coupon-page URL) | Rate, exclusions, categories, coupons and deals, similar domains |
| `list_featured` | optional `query` and `limit` | Featured cards with the engine rate and, when they differ, the card string |

All three set `readOnlyHint`, `idempotentHint`, and `openWorldHint`. Failures become tool errors. A missing store is `not_found`. A bad domain is `invalid`.

## Privacy

Projection drops `userId`, any key whose name contains `token`, `commissioningInfo`, `redirects`, `affiliateURL`, and `affiliateTemplate`. A final walk deletes leftover JWT-shaped strings (`eyJ….….…`) and any remaining `userId` key. The tool refuses to return text if that walk still sees a JWT or `userId`. Fixtures are small re-encoded documents with those fields already removed. The privacy test reads every file under `test/fixtures` and the JSON of each tool call.

## Configuration

| Variable | Default | Effect |
| --- | --- | --- |
| `COS_BASE_URL` | `https://capitaloneshopping.com` | Catalog origin. `http:` and `https:` only. |
| `COS_MIN_INTERVAL_MS` | `1000` | Gap between catalog requests. Concurrency stays 1. |
| `COS_CACHE` | enabled | `0` disables the memory cache. |
| `COS_DIRECTORY_TTL_MS` | `3600000` | Directory page lifetime. |
| `COS_STORE_TTL_MS` | `900000` | Store page lifetime. |
| `COS_LIVE` | unset | `1` runs the opt-in live test. CI leaves it unset. |

## Release

CI (Node 22) runs lint, typecheck, `vitest run`, build, and smoke. Smoke lists tools over stdio and does not fetch the catalog. `release.yml` matches iconify-mcp: tag `vX.Y.Z` must equal `package.json`, npm is at least 11.5.1, and publish uses OIDC trusted publishing with provenance. Nobody publishes from a laptop.

## Tests

- Decoder unit tests, including a committed trimmed directory fixture.
- Money formatting, path allowlist, cache expiry, and the request gate.
- Client tests with a stub `fetch`: no network, retries, redirect refusal, and the `/api/` rejection.
- Tool tests through an in-memory MCP client for all three tools.
- Privacy test over fixtures and tool output.
- `COS_LIVE=1` fetches letter `x` and one store page.
