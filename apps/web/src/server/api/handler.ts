import { createHash } from "node:crypto";
import { type Scope, hasScope } from "@aissistance/core";
import { and, eq, lt, sql } from "drizzle-orm";
import { type Tx, systemDb, withUser } from "../db/client";
import { idempotencyKeys } from "../db/schema";
import type { Actor } from "../repo/actor";
import { createProposal } from "../repo/proposals";
import { type TokenRow, findActiveToken, touchToken } from "../repo/tokens";
import { ApiError, errorResponse } from "./errors";
import { type Operation, type OperationName, operations } from "./operations";
import { toApi } from "./serialize";

type RouteCtx = { params: Promise<Record<string, string>> };

export type ApiContext = {
  token: TokenRow;
  actor: Actor;
  params: Record<string, string>;
  url: URL;
};

async function authenticate(req: Request): Promise<TokenRow> {
  const header = req.headers.get("authorization") ?? "";
  const match = /^Bearer\s+(\S+)$/i.exec(header);
  if (!match?.[1]) {
    throw new ApiError(401, "unauthorized", "Send an agent token: Authorization: Bearer aiss_...");
  }
  const token = await findActiveToken(match[1]);
  if (!token) throw new ApiError(401, "unauthorized", "Unknown or revoked token.");
  return token;
}

function requireScope(token: TokenRow, scope: Scope) {
  if (!hasScope(token.scopes, scope)) {
    throw new ApiError(403, "forbidden", `This token lacks the "${scope}" scope.`, {
      required: scope,
      granted: token.scopes,
    });
  }
}

/** Fixed one-minute window per token. Counts writes only. */
async function checkRateLimit(token: TokenRow) {
  const db = systemDb();
  const rows = await db.execute<{ count: number }>(sql`
    insert into rate_windows (token_id, window_start, count)
    values (${token.id}, date_trunc('minute', now()), 1)
    on conflict (token_id, window_start) do update set count = rate_windows.count + 1
    returning count`);
  const count = Number(rows[0]?.count ?? 0);
  if (Math.random() < 0.02) {
    await db.execute(sql`delete from rate_windows where window_start < now() - interval '1 hour'`);
  }
  if (count > token.writesPerMinute) {
    const retry = 60 - new Date().getUTCSeconds();
    throw new ApiError(
      429,
      "rate_limited",
      `Write limit of ${token.writesPerMinute} per minute reached.`,
      undefined,
      { "Retry-After": String(retry) },
    );
  }
}

function actorFor(token: TokenRow, meta: { reason?: unknown; source_url?: unknown }): Actor {
  return {
    type: "agent",
    userId: token.userId,
    tokenId: token.id,
    label: token.name,
    reason: typeof meta.reason === "string" ? meta.reason.slice(0, 500) : undefined,
    sourceUrl:
      typeof meta.source_url === "string" && /^https?:\/\//.test(meta.source_url)
        ? meta.source_url.slice(0, 2000)
        : undefined,
  };
}

/** A GET endpoint. Needs the `read` scope. */
export function readRoute(fn: (tx: Tx, ctx: ApiContext) => Promise<unknown>) {
  return async (req: Request, routeCtx: RouteCtx) => {
    try {
      const token = await authenticate(req);
      requireScope(token, "read");
      const params = await routeCtx.params;
      const ctx = { token, actor: actorFor(token, {}), params, url: new URL(req.url) };
      const result = await withUser(token.userId, (tx) => fn(tx, ctx));
      await touchToken(token.id);
      return Response.json(toApi(result));
    } catch (e) {
      return errorResponse(e);
    }
  };
}

/** A GET endpoint that only needs a valid token (no scope), e.g. playbooks. */
export function publicReadRoute(
  fn: (ctx: { url: URL; params: Record<string, string> }) => Promise<unknown>,
) {
  return async (req: Request, routeCtx: RouteCtx) => {
    try {
      const token = await authenticate(req);
      const params = await routeCtx.params;
      const result = await fn({ url: new URL(req.url), params });
      await touchToken(token.id);
      return Response.json(toApi(result));
    } catch (e) {
      return errorResponse(e);
    }
  };
}

type Stored = { status: number; body: unknown };

/**
 * A write endpoint bound to an operation. It checks scope and rate limit, honours
 * Idempotency-Key, and either applies the change (direct tokens) or files a proposal
 * (propose tokens, answered with 202).
 */
export function writeRoute(name: OperationName) {
  const op: Operation = operations[name];
  return async (req: Request, routeCtx: RouteCtx) => {
    try {
      const token = await authenticate(req);
      requireScope(token, op.scope);
      await checkRateLimit(token);
      const params = await routeCtx.params;
      const text = await req.text();
      let raw: Record<string, unknown> = {};
      if (text.trim()) {
        try {
          raw = JSON.parse(text);
        } catch {
          throw new ApiError(400, "invalid_json", "The request body is not valid JSON.");
        }
      }
      if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
        throw new ApiError(400, "invalid_json", "The request body must be a JSON object.");
      }
      const { reason, source_url, ...rawBody } = raw;
      const body = op.body.parse(rawBody);
      const actor = actorFor(token, { reason, source_url });

      const key = req.headers.get("idempotency-key")?.trim();
      const hash = createHash("sha256")
        .update(`${req.method} ${new URL(req.url).pathname} ${text}`)
        .digest("hex");
      if (key) {
        const [prev] = await systemDb()
          .select()
          .from(idempotencyKeys)
          .where(and(eq(idempotencyKeys.tokenId, token.id), eq(idempotencyKeys.key, key)));
        if (prev) {
          if (prev.requestHash !== hash) {
            throw new ApiError(
              409,
              "idempotency_conflict",
              "This Idempotency-Key was used with a different request.",
            );
          }
          return Response.json(prev.response, {
            status: prev.statusCode,
            headers: { "Idempotent-Replayed": "true" },
          });
        }
      }

      const stored: Stored = await withUser(token.userId, async (tx) => {
        if (token.autonomy === "propose" && !op.directIf?.(body)) {
          const proposal = await createProposal(tx, {
            userId: token.userId,
            tokenId: token.id,
            operation: name,
            params,
            body: rawBody,
            summary: op.summary(body, params),
            reason: actor.reason,
            sourceUrl: actor.sourceUrl,
          });
          return { status: 202, body: { proposal: toApi(proposal) } };
        }
        const result = await op.apply(tx, actor, params, body as never);
        return { status: op.status ?? 200, body: toApi(result) };
      });

      if (key) {
        await systemDb()
          .insert(idempotencyKeys)
          .values({
            tokenId: token.id,
            key: key.slice(0, 200),
            requestHash: hash,
            statusCode: stored.status,
            response: stored.body as object,
          })
          .onConflictDoNothing();
        if (Math.random() < 0.02) {
          await systemDb()
            .delete(idempotencyKeys)
            .where(lt(idempotencyKeys.createdAt, new Date(Date.now() - 7 * 86_400_000)));
        }
      }
      await touchToken(token.id);
      return Response.json(stored.body, { status: stored.status });
    } catch (e) {
      return errorResponse(e);
    }
  };
}
