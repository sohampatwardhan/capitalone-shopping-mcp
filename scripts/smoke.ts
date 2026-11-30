/**
 * Stdio smoke test for the built CLI.
 *
 * Connects to `dist/cli.js`, checks the server name, and checks the tool list.
 * It does not call a tool, so it does not fetch the catalog.
 */

import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StdioClientTransport } from "@modelcontextprotocol/sdk/client/stdio.js";

/**
 * Repository root, one directory above this script.
 */
const root = join(dirname(fileURLToPath(import.meta.url)), "..");

/**
 * Runs the offline smoke check.
 *
 * @returns A promise that resolves after the client is closed.
 * @throws Error when the build is missing, the server name is wrong, or the tool list changed.
 */
async function main(): Promise<void> {
  const cli = join(root, "dist/cli.js");
  if (!existsSync(cli)) {
    throw new Error("dist/cli.js is missing. Run npm run build first.");
  }

  const helpText = await new Promise<string>((resolve, reject) => {
    const child = spawn(process.execPath, [cli, "--help"], { cwd: root });
    let stdout = "";
    child.stdout.on("data", (chunk: Buffer) => {
      stdout += chunk.toString("utf8");
    });
    child.on("error", reject);
    child.on("exit", (code) => {
      if (code !== 0) reject(new Error(`--help exited ${code ?? "null"}`));
      else resolve(stdout);
    });
  });
  if (!helpText.includes("read-only") || !helpText.includes("COS_MIN_INTERVAL_MS")) {
    throw new Error("--help did not describe the read-only catalog client.");
  }

  const mcpTransport = new StdioClientTransport({
    command: process.execPath,
    args: [cli],
    cwd: root,
    stderr: "inherit",
  });
  const client = new Client({ name: "capitalone-shopping-mcp-smoke", version: "0.0.0" });
  await client.connect(mcpTransport);
  try {
    const server = client.getServerVersion();
    if (server?.name !== "capitalone-shopping-mcp") {
      throw new Error(`Unexpected server name: ${server?.name ?? "missing"}`);
    }
    const listed = await client.listTools();
    const names = listed.tools.map((tool) => tool.name).sort();
    const expected = ["get_store_offers", "list_featured", "search_stores"];
    if (names.join() !== expected.join()) {
      throw new Error(`Unexpected tools: ${names.join(", ")}`);
    }
    process.stderr.write(`smoke ok: ${names.join(", ")}\n`);
  } finally {
    await client.close();
  }
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
