/**
 * Public API for embedding the Capital One Shopping MCP server.
 *
 * Hosts that do not shell out to the CLI import the server factory, the HTTP
 * transport, and the catalog client from this module.
 *
 * @packageDocumentation
 */

export { ShoppingClient, type ShoppingClientOptions } from "./shopping/client.js";
export { ShoppingError, type ShoppingErrorCode } from "./shopping/errors.js";
export { decodeTurboStream } from "./shopping/turbo-stream.js";
export { startHttpServer, type HttpServerOptions, type RunningHttpServer } from "./http.js";
export { createShoppingServer, clientFromEnv, type ShoppingServerOptions } from "./server.js";
export { SERVER_NAME, USER_AGENT, VERSION } from "./version.js";
