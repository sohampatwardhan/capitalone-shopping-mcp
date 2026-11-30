# Tasks: Capital One Shopping MCP

## Specs and CI

- [x] Write requirements, design, and this task list
- [x] Add MIT license
- [x] Add `ci.yml` (lint, typecheck, fixture tests, build, offline smoke)
- [x] Add `release.yml` (OIDC trusted publishing, provenance, tag must match package.json)

## Decoder

- [x] Implement turbo-stream decode (sentinels, typed tags, deferred lines, shared references)
- [x] Add unit tests and a trimmed directory fixture with no JWT and no userId

## Catalog client

- [x] Allowlist the two public `.data` documents and reject `/api/` and off-catalog redirects
- [x] Rate-limit at one request at a time, default 1 second apart, with a TTL cache
- [x] Set a descriptive User-Agent and do not send cookies
- [x] Project directory rows, featured rates, and store coupons
- [x] Format percentage amounts as basis points and fixed amounts as US cents
- [x] Strip reward JWTs, user ids, commissioning blobs, and activation redirects

## MCP server

- [x] Register `search_stores`, `get_store_offers`, and `list_featured`
- [x] Cover each tool with an in-memory fixture test
- [x] Add a privacy test that fails if a JWT-shaped string or a user id key appears
- [x] Add stdio and localhost HTTP entrypoints and an offline smoke script
- [x] Document install, tools, polite use, privacy, and the no-affiliation disclaimer

## Release hygiene

- [x] Leave npm publish and GitHub Release creation to the owner
- [x] Do not commit raw captures
