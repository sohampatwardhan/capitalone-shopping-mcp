#!/usr/bin/env node
/**
 * Command-line entry for `capitalone-shopping-mcp`.
 *
 * With no flags the process speaks MCP over stdin and stdout. `--http` listens
 * for stateless Streamable HTTP instead. Logs go to stderr so they stay off
 * the JSON-RPC stream.
 *
 * @packageDocumentation
 * @remarks
 * HTTP mode does not authenticate clients. Bind it to localhost unless another
 * process is enforcing access. The catalog client is read-only.
 */

import { parseArgs } from "node:util";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { startHttpServer } from "./http.js";
import { createShoppingServer } from "./server.js";
import { VERSION } from "./version.js";

/**
 * Usage text printed for `--help` and `-h`.
 */
const help = `capitalone-shopping-mcp ${VERSION}

Unofficial read-only MCP server for public Capital One Shopping rewards and coupons.
Not affiliated with Capital One. Does not sign in or activate offers.

Usage:
  capitalone-shopping-mcp                 Start the stdio MCP server
  capitalone-shopping-mcp --http          Start Streamable HTTP on 127.0.0.1:3333
  capitalone-shopping-mcp --http --port 8787 --host 127.0.0.1

Environment:
  COS_BASE_URL               Catalog origin (default https://capitaloneshopping.com)
  COS_MIN_INTERVAL_MS        Minimum gap between catalog requests (default 1000)
  COS_DIRECTORY_TTL_MS       Directory cache lifetime in milliseconds (default 3600000)
  COS_STORE_TTL_MS           Store page cache lifetime in milliseconds (default 900000)
  COS_CACHE=0                Disable the in-memory cache

HTTP mode does not authenticate clients. Keep it on localhost.
`;

/**
 * Parses CLI flags and starts either the stdio server or Streamable HTTP.
 *
 * @returns A promise that stays pending while the stdio server is connected.
 * HTTP mode resolves once the port is listening; the process then stays alive
 * with the open server.
 * @throws Error when `--port` is present but not an integer from 1 through 65535.
 */
async function main(): Promise<void> {
  const { values } = parseArgs({
    options: {
      http: { type: "boolean", default: false },
      port: { type: "string" },
      host: { type: "string" },
      help: { type: "boolean", short: "h", default: false },
    },
    strict: true,
  });

  if (values.help) {
    process.stdout.write(help);
    return;
  }

  if (values.http || values.port || values.host) {
    const port = values.port ? Number(values.port) : 3333;
    if (!Number.isInteger(port) || port < 1 || port > 65535) {
      throw new Error(`Port "${values.port}" is not valid.`);
    }
    const running = await startHttpServer({ host: values.host ?? "127.0.0.1", port });
    console.error(`capitalone-shopping-mcp listening on ${running.url}`);
    return;
  }

  const server = createShoppingServer();
  const transport = new StdioServerTransport();
  await server.connect(transport);
  console.error("capitalone-shopping-mcp running on stdio");
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
