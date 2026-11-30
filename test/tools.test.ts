import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { describe, expect, it } from "vitest";
import { ShoppingClient } from "../src/shopping/client.js";
import { createShoppingServer } from "../src/server.js";
import { ancestryDocument, autozoneDocument, letterADocument, letterBDocument, offlineOptions, stubFetch } from "./helpers.js";

interface ToolContent {
  type: string;
  text?: string;
}

interface ToolResult {
  content?: ToolContent[];
  isError?: boolean;
}

/**
 * Connects an in-memory MCP client to a server backed by the fixture catalog.
 *
 * @returns The client, the paths the stub saw, and a close function.
 */
async function connect() {
  const stub = stubFetch({
    "/s/all/a.data": letterADocument(true),
    "/s/all/b.data": letterBDocument(),
    "/s/ancestry.com/coupon.data": ancestryDocument(true),
    "/s/autozone.com/coupon.data": autozoneDocument(),
  });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  const server = createShoppingServer({
    client: new ShoppingClient(offlineOptions(stub.fetch)),
  });
  await server.connect(serverTransport);
  const mcp = new Client({ name: "capitalone-shopping-mcp-test", version: "0.0.0" });
  await mcp.connect(clientTransport);
  return {
    mcp,
    calls: stub.calls,
    async close() {
      await mcp.close();
      await server.close();
    },
  };
}

/**
 * Text of a tool result.
 *
 * @param result - MCP tool result.
 * @returns The joined text blocks.
 */
function textOf(result: ToolResult): string {
  return (result.content ?? []).map((item) => item.text ?? "").join("\n");
}

describe("MCP tools", () => {
  it("lists the three tools and answers from fixtures", async () => {
    const { mcp, calls, close } = await connect();
    try {
      const listed = await mcp.listTools();
      expect(listed.tools.map((tool) => tool.name).sort()).toEqual([
        "get_store_offers",
        "list_featured",
        "search_stores",
      ]);
      expect(mcp.getServerVersion()?.name).toBe("capitalone-shopping-mcp");

      const search = (await mcp.callTool({
        name: "search_stores",
        arguments: { query: "blayne", limit: 5 },
      })) as ToolResult;
      expect(search.isError).toBeFalsy();
      expect(textOf(search)).toContain("aridblayne.com");
      expect(textOf(search)).toContain('"reward": null');

      const featured = (await mcp.callTool({
        name: "list_featured",
        arguments: { query: "ancestry" },
      })) as ToolResult;
      expect(featured.isError).toBeFalsy();
      expect(textOf(featured)).toContain("7.5%");
      expect(textOf(featured)).toContain("cardRewardDiffers");
      expect(textOf(featured)).toContain("6%");

      const offers = (await mcp.callTool({
        name: "get_store_offers",
        arguments: { store: "autozone.com" },
      })) as ToolResult;
      expect(offers.isError).toBeFalsy();
      expect(textOf(offers)).toContain("CYBER20");
      expect(textOf(offers)).toContain("did not activate");

      const ancestry = (await mcp.callTool({
        name: "get_store_offers",
        arguments: { store: "Ancestry" },
      })) as ToolResult;
      expect(ancestry.isError).toBeFalsy();
      const body = textOf(ancestry);
      expect(body).toContain("7.5%");
      expect(body).toContain("Hobbies");
      expect(body).not.toContain("userId");
      expect(body).not.toMatch(/eyJ[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}\.[A-Za-z0-9_-]{8,}/);
      expect(body).not.toContain("person-1");
      expect(calls.some((call) => call.includes("/api/"))).toBe(false);

      const missing = (await mcp.callTool({
        name: "get_store_offers",
        arguments: { store: "not-a-store" },
      })) as ToolResult;
      expect(missing.isError).toBe(true);
    } finally {
      await close();
    }
  });
});
