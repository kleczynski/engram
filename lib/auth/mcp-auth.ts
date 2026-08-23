import { timingSafeEqual } from "node:crypto";

import { optionalEnv } from "@/lib/env";

/**
 * Validates an incoming request's Bearer token against ENGRAM_MCP_API_KEY
 * using constant-time comparison to protect against timing attacks.
 */
export function verifyMcpAuth(request: Request): { authorized: boolean; error?: string } {
  const apiKey = optionalEnv("ENGRAM_MCP_API_KEY");
  if (!apiKey) {
    return {
      authorized: false,
      error: "ENGRAM_MCP_API_KEY is not configured on the server.",
    };
  }

  const authHeader = request.headers.get("authorization") || request.headers.get("Authorization");
  if (!authHeader) {
    return {
      authorized: false,
      error: "Missing Authorization header. Expected Bearer token.",
    };
  }

  const match = authHeader.match(/^Bearer\s+(.+)$/i);
  if (!match) {
    return {
      authorized: false,
      error: "Invalid Authorization format. Expected: Bearer <token>",
    };
  }

  const token = match[1].trim();

  const keyBuffer = Buffer.from(apiKey, "utf8");
  const tokenBuffer = Buffer.from(token, "utf8");

  if (keyBuffer.length !== tokenBuffer.length) {
    return { authorized: false, error: "Invalid MCP API key." };
  }

  const valid = timingSafeEqual(keyBuffer, tokenBuffer);
  return valid ? { authorized: true } : { authorized: false, error: "Invalid MCP API key." };
}
