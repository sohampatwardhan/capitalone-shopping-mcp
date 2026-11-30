/**
 * MCP tools for the public Capital One Shopping catalog.
 *
 * The tools look up store names, featured rates, and coupons. They do not
 * sign in, activate cash back, or return reward credentials.
 */

import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import type { ShoppingClient } from "../shopping/client.js";
import { asToolError, toolText } from "./result.js";

/**
 * Hints advertised on every tool. The server only reads the public catalog.
 */
const annotations = {
  readOnlyHint: true,
  destructiveHint: false,
  idempotentHint: true,
  openWorldHint: true,
} as const;

/**
 * Registers `search_stores`, `get_store_offers`, and `list_featured`.
 *
 * @param server - MCP server that will own the tools.
 * @param client - Catalog client shared by every tool call.
 */
export function registerShoppingTools(server: McpServer, client: ShoppingClient): void {
  server.registerTool(
    "search_stores",
    {
      title: "Search stores",
      description:
        "Search the public Capital One Shopping directory by store name or domain. Directory rows include a name and domain. Featured stores also include the rewards-engine rate when one is published. Percentage rates are basis points (750 is 7.5%) and fixed rates are US cents. This does not sign in or activate an offer. A store that is not featured has no rate until you call get_store_offers.",
      inputSchema: {
        query: z.string().min(1).max(120).describe("Store name or domain, for example Ancestry or ancestry.com."),
        limit: z.number().int().min(1).max(25).optional().describe("Maximum matches to return. Default 10."),
        letter: z
          .string()
          .optional()
          .describe("Search only one directory page: a single letter a-z, or 0-9. Omit to search the whole directory."),
      },
      annotations,
    },
    async (args) => {
      try {
        const page = await client.search(args.query, args.limit ?? 10, args.letter);
        return toolText(
          `${page.hits.length} store match${page.hits.length === 1 ? "" : "es"} for "${args.query.trim()}" (${page.scanned} names scanned). Rates appear only for featured stores. Call get_store_offers with a domain for coupons.`,
          page,
        );
      } catch (error) {
        return asToolError(error);
      }
    },
  );

  server.registerTool(
    "get_store_offers",
    {
      title: "Get store offers",
      description:
        "Get the public rewards rate and coupons for one Capital One Shopping store. Pass a domain, a store name, or the store's coupon page URL. The rewards-engine amount is basis points for a percentage (750 is 7.5%) and US cents for a fixed amount. Reward tokens and user ids are removed. This does not activate cash back or sign in.",
      inputSchema: {
        store: z
          .string()
          .min(1)
          .max(200)
          .describe("Domain (ancestry.com), store name (Ancestry), or a capitaloneshopping.com coupon page URL."),
      },
      annotations,
    },
    async (args) => {
      try {
        const offers = await client.offersFor(args.store);
        const rate = offers.reward ? `${offers.reward.display} from the rewards engine` : "no rewards-engine rate";
        return toolText(
          `${offers.name} (${offers.tld}): ${rate}. ${offers.coupons.length} current offer${offers.coupons.length === 1 ? "" : "s"}. Open ${offers.url} to view the public page. This lookup did not activate anything.`,
          offers,
        );
      } catch (error) {
        return asToolError(error);
      }
    },
  );

  server.registerTool(
    "list_featured",
    {
      title: "List featured stores",
      description:
        "List featured Capital One Shopping stores and the live rewards-engine rate when the directory publishes one. The card's cashback string can be stale; when cardRewardDiffers is true, use the rewards-engine display. Percentage amounts are basis points and fixed amounts are US cents. This does not activate offers.",
      inputSchema: {
        query: z.string().min(1).max(120).optional().describe("Optional name or domain filter."),
        limit: z.number().int().min(1).max(200).optional().describe("Maximum rows to return. Omit for the full featured set."),
      },
      annotations,
    },
    async (args) => {
      try {
        const rows = await client.listFeatured(args.query, args.limit);
        return toolText(
          `${rows.length} featured store${rows.length === 1 ? "" : "s"}. Use the rewards-engine display when it differs from the card string.`,
          { stores: rows },
        );
      } catch (error) {
        return asToolError(error);
      }
    },
  );
}
