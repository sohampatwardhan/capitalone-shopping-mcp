/**
 * Turns catalog results into MCP tool content.
 */

import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { ShoppingError } from "../shopping/errors.js";

/**
 * Builds a successful tool result from a summary line and a JSON payload.
 *
 * @param summary - First line of the text block.
 * @param data - JSON-ready payload. It is pretty-printed with two-space indentation.
 * @returns An MCP tool result with one text block.
 */
export function toolText(summary: string, data: unknown): CallToolResult {
  return {
    content: [{ type: "text", text: `${summary}\n\n${JSON.stringify(data, null, 2)}` }],
  };
}

/**
 * Turns a thrown value into an MCP tool error.
 *
 * @param error - The rejection or thrown value from a tool handler.
 * @returns A result with `isError` set and a single text block.
 *
 * @remarks
 * {@link ShoppingError} is an expected catalog or argument failure, so it is
 * not logged. Any other error is written to stderr before the message is returned.
 */
export function asToolError(error: unknown): CallToolResult {
  if (!(error instanceof ShoppingError)) {
    console.error("[capitalone-shopping-mcp]", error);
  }
  const message = error instanceof Error ? error.message : "Unexpected error.";
  return {
    isError: true,
    content: [{ type: "text", text: message }],
  };
}
