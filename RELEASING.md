# Releasing

`@sohampatwardhan/capitalone-shopping-mcp` is published only by `.github/workflows/release.yml`, using GitHub OIDC trusted publishing. Do not run `npm publish` from a laptop or an agent session, and do not create an npm token.

## Trusted publisher

Before the first release, add this repository as a trusted publisher on the npm package:

1. On npmjs.com, open the package `@sohampatwardhan/capitalone-shopping-mcp` (create it through npm's GitHub Actions trusted-publisher setup if it does not exist yet).
2. Open **Settings → Trusted Publisher** and choose GitHub Actions.
3. Set the repository to `sohampatwardhan/capitalone-shopping-mcp`.
4. Set the workflow filename to `release.yml`.
5. Leave the environment empty unless you later add a GitHub environment to that workflow.

Publishing does not use `NPM_TOKEN` once that publisher is in place. The workflow's `id-token: write` permission is what authenticates `npm publish --provenance --access public`.

## Tag

On `main`, after the release commit is there:

```bash
npm version patch   # or minor, or major
git push --follow-tags
```

Run those commands from `main`. A tag pushed from a feature branch does not release. Do not move a tag or publish the same version again.

`npm version` updates `package.json` and `package-lock.json` and creates the matching tag. `src/version.ts` reads the version from `package.json`, so leave that file's version line alone. Do not hand-edit the version.

The workflow rejects a tag that is not `v` plus the `package.json` version, then runs `npm ci`, lint, typecheck, test, build, and smoke, publishes with `npm publish --provenance --access public`, and opens a GitHub Release with generated notes.

`prepublishOnly` compiles TypeScript into `dist/` before the package is packed. The workflow also runs `npm run build` before publish.
