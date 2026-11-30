/**
 * MCP server factory for the public Capital One Shopping catalog.
 */

import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { ShoppingClient, type ShoppingClientOptions } from "./shopping/client.js";
import { registerShoppingTools } from "./mcp/tools.js";
import { SERVER_NAME, VERSION } from "./version.js";

/**
 * Construction options for {@link createShoppingServer}.
 */
export interface ShoppingServerOptions {
  /**
   * Catalog client used by every tool.
   *
   * @remarks
   * When omitted, {@link clientFromEnv} creates one. Tests pass a client whose `fetch` is a stub.
   */
  client?: ShoppingClient;

  /**
   * Options forwarded to {@link clientFromEnv} when {@link ShoppingServerOptions.client} is omitted.
   */
  clientOptions?: ShoppingClientOptions;

  /**
   * MCP server name reported during initialization.
   *
   * @defaultValue {@link SERVER_NAME}
   */
  name?: string;

  /**
   * MCP server version reported during initialization.
   *
   * @defaultValue {@link VERSION}
   */
  version?: string;
}

/**
 * Creates an MCP server with the shopping tools registered.
 *
 * @param options - Optional client, name, and version overrides.
 * @returns A server ready for `connect`. The caller supplies stdio, HTTP, or an in-memory transport.
 *
 * @example
 *
 * ```ts
 * const server = createShoppingServer();
 * await server.connect(transport);
 * ```
 */
export function createShoppingServer(options: ShoppingServerOptions = {}): McpServer {
  const client = options.client ?? clientFromEnv(options.clientOptions);
  const server = new McpServer({
    name: options.name ?? SERVER_NAME,
    version: options.version ?? VERSION,
  });
  registerShoppingTools(server, client);
  return server;
}

/**
 * Builds a {@link ShoppingClient} from process environment variables.
 *
 * Reads `COS_BASE_URL`, `COS_MIN_INTERVAL_MS`, `COS_CACHE`, `COS_DIRECTORY_TTL_MS`,
 * and `COS_STORE_TTL_MS`. `COS_CACHE=0` disables the memory cache. A non-numeric
 * interval or TTL is ignored and the default is kept.
 *
 * @param overrides - Options applied after the environment. A field set here replaces the environment value.
 * @returns A client configured for this process.
 * @throws {@link ShoppingError} when `COS_BASE_URL` is not an http(s) URL. The check happens on the first request.
 */
export function clientFromEnv(overrides: ShoppingClientOptions = {}): ShoppingClient {
  return new ShoppingClient({
    baseUrl: process.env.COS_BASE_URL || undefined,
    minIntervalMs: numberFromEnv(process.env.COS_MIN_INTERVAL_MS),
    directoryTtlMs: numberFromEnv(process.env.COS_DIRECTORY_TTL_MS),
    storeTtlMs: numberFromEnv(process.env.COS_STORE_TTL_MS),
    cache: process.env.COS_CACHE === "0" ? false : undefined,
    ...overrides,
  });
}

/**
 * Parses a non-negative environment number.
 *
 * @param value - Raw environment value.
 * @returns The number, or `undefined` when the value is missing or not a finite number.
 */
function numberFromEnv(value: string | undefined): number | undefined {
  if (!value) return undefined;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) return undefined;
  return parsed;
}
