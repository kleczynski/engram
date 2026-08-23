import { NextResponse } from "next/server";

import { verifyMcpAuth } from "@/lib/auth/mcp-auth";
import { executeMcpTool, MCP_TOOLS } from "@/lib/mcp/tools";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type JsonRpcRequest = {
  jsonrpc: string;
  id?: string | number | null;
  method: string;
  params?: Record<string, unknown>;
};

function jsonRpcResponse(id: string | number | null | undefined, result: unknown) {
  return NextResponse.json({
    jsonrpc: "2.0",
    id: id ?? null,
    result,
  });
}

function jsonRpcError(
  id: string | number | null | undefined,
  code: number,
  message: string,
  data?: unknown,
  status = 200,
) {
  return NextResponse.json(
    {
      jsonrpc: "2.0",
      id: id ?? null,
      error: {
        code,
        message,
        data,
      },
    },
    { status },
  );
}

export async function POST(request: Request) {
  // 1. Verify Bearer token authorization
  const auth = verifyMcpAuth(request);
  if (!auth.authorized) {
    return jsonRpcError(null, -32000, auth.error ?? "Unauthorized", undefined, 401);
  }

  // 2. Parse JSON-RPC 2.0 payload
  let body: JsonRpcRequest;
  try {
    body = (await request.json()) as JsonRpcRequest;
  } catch {
    return jsonRpcError(null, -32700, "Parse error: Invalid JSON payload.");
  }

  const { id, method, params = {} } = body;

  if (body.jsonrpc !== "2.0" || !method) {
    return jsonRpcError(id, -32600, "Invalid Request: Expected JSON-RPC 2.0 payload.");
  }

  try {
    switch (method) {
      case "initialize":
        return jsonRpcResponse(id, {
          protocolVersion: "2024-11-05",
          serverInfo: {
            name: "engram-memory-server",
            version: "0.1.0",
          },
          capabilities: {
            tools: {},
          },
        });

      case "tools/list":
        return jsonRpcResponse(id, {
          tools: MCP_TOOLS,
        });

      case "tools/call": {
        const toolName = params.name as string | undefined;
        const toolArgs = (params.arguments ?? {}) as Record<string, unknown>;

        if (!toolName) {
          return jsonRpcError(id, -32602, "Invalid params: Missing tool 'name'.");
        }

        try {
          const toolResult = await executeMcpTool(toolName, toolArgs);
          return jsonRpcResponse(id, {
            content: [
              {
                type: "text",
                text: typeof toolResult === "string" ? toolResult : JSON.stringify(toolResult, null, 2),
              },
            ],
            isError: false,
          });
        } catch (toolError) {
          const errorMessage =
            toolError instanceof Error ? toolError.message : String(toolError);
          return jsonRpcResponse(id, {
            content: [
              {
                type: "text",
                text: JSON.stringify({ error: errorMessage }),
              },
            ],
            isError: true,
          });
        }
      }

      default:
        return jsonRpcError(id, -32601, `Method not found: "${method}".`);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : "Internal server error";
    return jsonRpcError(id, -32603, message);
  }
}
