# Requirements: Capital One Shopping MCP

Unofficial, read-only MCP server that lets an agent look up public Capital One Shopping store rewards and coupons. Issue #1 is the spec of record. This server is not affiliated with Capital One.

## Requirement 1: Public catalog only

**User story:** As an agent, I want store rewards and coupons from the public signed-out site, so I can compare offers without an account.

### Acceptance criteria

1. The server shall read only `GET /s/all/{a-z|0-9}.data` and `GET /s/{tld}/coupon.data` on `https://capitaloneshopping.com`.
2. The server shall not sign in, shall not activate cash back, and shall not call account or `/api/` endpoints.
3. The server shall not send cookies and shall not follow a redirect onto a non-catalog URL.
4. The server shall send a descriptive User-Agent that identifies this package and states that the access is read-only.

## Requirement 2: Polite client

**User story:** As the site operator, I want agents to fetch the catalog slowly and reuse results, so a shopping lookup does not stampede the origin.

### Acceptance criteria

1. The client shall send at most one catalog request at a time.
2. The client shall wait at least one second between catalog requests unless `COS_MIN_INTERVAL_MS` overrides the gap.
3. The client shall cache directory pages and store pages in memory with a TTL, and `COS_CACHE=0` shall disable that cache.
4. The client shall retry HTTP 429 and 5xx a small number of times and shall not retry a refusal or a not-found response.

## Requirement 3: Reference-encoded payloads

**User story:** As a maintainer, I want a tested decoder for the Remix single-fetch turbo-stream body, so catalog fields are read from the real `.data` documents.

### Acceptance criteria

1. The decoder shall resolve `_index` object keys, array references, and the negative sentinels for null, undefined, NaN, infinities, negative zero, and array holes.
2. The decoder shall accept the typed tags used by turbo-stream v2 (Date, URL, BigInt, RegExp, Symbol, Set, Map, Error, null-prototype object, Promise, and previous-resolved).
3. The decoder shall apply deferred `P` and `E` lines in the same buffered body.
4. Unit tests shall cover those cases and a trimmed directory fixture.

## Requirement 4: Tools

**User story:** As an agent, I want to search stores, open one store's offers, and list featured rates, so I can recommend a public offer.

### Acceptance criteria

1. `search_stores` shall match a name or domain against the directory and return the public store page URL. Directory rows have a name and domain only. A featured rate is included when that domain is in the featured set.
2. `get_store_offers` shall load `/s/{tld}/coupon.data` and return the rewards-engine rate, exclusions, categories, and coupons or deals.
3. Percentage rewards shall be basis points (750 is 7.5%). Fixed rewards shall be US cents (5000 is $50.00). When the directory card string disagrees with the rewards engine, the engine amount is the rate to show and the card string is labeled as the card value.
4. `list_featured` shall return the featured set and the rewards-engine rate when `rewardsEngineData` has that domain.
5. Each tool shall be covered by a fixture test that does not open a network connection.

## Requirement 5: Privacy

**User story:** As a shopper, I want reward tokens and user ids kept out of agent context and out of the git history, so a lookup cannot leak signed reward credentials.

### Acceptance criteria

1. Tool output shall omit `userId`, reward `token` values, commissioning blobs, activation redirects, and any JWT-shaped string.
2. Committed fixtures shall be trimmed and shall not contain a JWT-shaped string or the property name `userId`.
3. A test shall fail if a JWT-shaped string or `userId` appears in committed fixtures or in tool output.

## Requirement 6: Repository

**User story:** As the package owner, I want the same release path as iconify-mcp, so publishing stays on GitHub OIDC and does not use an npm token.

### Acceptance criteria

1. CI shall run lint, typecheck, fixture tests, build, and an offline smoke check on pull requests. CI shall not call Capital One Shopping.
2. A live test may exist and shall run only when `COS_LIVE=1`.
3. `release.yml` shall publish with `npm publish --provenance --access public` on a `vX.Y.Z` tag, using GitHub OIDC, and shall refuse a tag that does not match `package.json`.
4. The README shall document install for Claude, Cursor, and other MCP clients, the tools, polite-use limits, the privacy caveat, and that this project is not affiliated with Capital One.
5. The license shall be MIT.
