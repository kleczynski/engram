import {
  getActiveInvestigationsSchema,
  handleGetActiveInvestigations,
} from "@/lib/mcp/tools/get-active-investigations";
import {
  getNodeContextSchema,
  handleGetNodeContext,
} from "@/lib/mcp/tools/get-node-context";
import {
  handleProposeLink,
  proposeLinkSchema,
} from "@/lib/mcp/tools/propose-link";
import {
  handleProposeNote,
  proposeNoteSchema,
} from "@/lib/mcp/tools/propose-note";
import {
  handleSearchVault,
  searchVaultSchema,
} from "@/lib/mcp/tools/search-vault";

export const MCP_TOOLS = [
  searchVaultSchema,
  getNodeContextSchema,
  getActiveInvestigationsSchema,
  proposeNoteSchema,
  proposeLinkSchema,
];

export async function executeMcpTool(name: string, args: Record<string, unknown>) {
  switch (name) {
    case "search_vault":
      return handleSearchVault(args as { query: string; limit?: number });
    case "get_node_context":
      return handleGetNodeContext(args as { nodeId: string });
    case "get_active_investigations":
      return handleGetActiveInvestigations();
    case "propose_note":
      return handleProposeNote(args as Parameters<typeof handleProposeNote>[0]);
    case "propose_link":
      return handleProposeLink(args as Parameters<typeof handleProposeLink>[0]);
    default:
      throw new Error(`Unknown MCP tool: "${name}".`);
  }
}
