/**
 * Identity strings shared by the CLI, the MCP server, and the catalog client.
 */

import { createRequire } from "node:module";

/**
 * CommonJS require bound to this module's URL.
 *
 * @remarks
 * The package does not enable JSON module imports. `createRequire` is how the
 * ESM build reads the `version` field from `package.json`.
 */
const require = createRequire(import.meta.url);

/**
 * Version string copied from this package's `package.json`.
 */
export const VERSION = (require("../package.json") as { version: string }).version;

/**
 * Product name reported to MCP clients and used in the User-Agent.
 */
export const SERVER_NAME = "capitalone-shopping-mcp";

/**
 * `User-Agent` header sent on catalog requests.
 *
 * @remarks
 * The URL points at this repository. The parenthetical says the client only
 * reads the public signed-out catalog.
 */
export const USER_AGENT = `${SERVER_NAME}/${VERSION} (+https://github.com/sohampatwardhan/capitalone-shopping-mcp; read-only public catalog)`;

/**
 * Public site origin. Catalog paths are resolved against this unless `COS_BASE_URL` is set.
 */
export const DEFAULT_BASE_URL = "https://capitaloneshopping.com";
