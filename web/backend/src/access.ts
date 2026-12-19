import { timingSafeEqual } from "node:crypto";
import type { FastifyRequest } from "fastify";

export function orbitdOrigin(value: string): string {
  const url = new URL(value);
  if (!["http:", "https:"].includes(url.protocol) || url.username || url.password ||
      url.pathname !== "/" || url.search || url.hash) {
    throw new Error("Invalid orbitd URL");
  }
  return url.origin;
}

export function matchesToken(actual: string, expected: string): boolean {
  const a = Buffer.from(actual);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

export function requestToken(request: FastifyRequest): string {
  const authorization = request.headers.authorization;
  if (authorization !== undefined) return /^Bearer ([^\s]+)$/i.exec(authorization)?.[1] ?? "";
  if (request.headers.upgrade?.toLowerCase() !== "websocket") return "";
  const protocols = request.headers["sec-websocket-protocol"]?.split(",").map(value => value.trim()) ?? [];
  const encoded = protocols.find(value => value.startsWith("orbit.auth."))?.slice("orbit.auth.".length);
  if (!protocols.includes("orbit.v1") || !encoded || !/^[\w-]+$/.test(encoded) || encoded.length > 2048) return "";
  const token = Buffer.from(encoded, "base64url").toString("utf8");
  return /^[^\s\x00-\x1f\x7f]+$/.test(token) ? token : "";
}

export function allowedOrigin(request: FastifyRequest, configured: Set<string>): boolean {
  const origin = request.headers.origin;
  if (!origin) return true;
  if (configured.size) return configured.has(origin);
  // Development reverse proxies preserve Host. Trust only the same HTTP origin.
  try {
    const url = new URL(origin);
    return ["http:", "https:"].includes(url.protocol) && url.origin === origin && url.host === request.headers.host;
  } catch {
    return false;
  }
}
