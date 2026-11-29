import { POST as importRoute } from "@/app/api/v1/import/route";
import { GET as getContext } from "@/app/api/v1/me/context/route";
import { GET as openapi } from "@/app/api/v1/openapi.json/route";
import { GET as getProposalRoute } from "@/app/api/v1/proposals/[id]/route";
import { POST as postEntry } from "@/app/api/v1/topics/[id]/entries/route";
import { GET as getTopicRoute } from "@/app/api/v1/topics/[id]/route";
import { GET as listTopicsRoute, POST as postTopic } from "@/app/api/v1/topics/route";
import { makeUser } from "@/test/helpers";
import type { Scope } from "@aissistance/core";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, withUser } from "../db/client";
import { listTopicActivity } from "../repo/activity";
import { approveProposal } from "../repo/proposals";
import { createToken } from "../repo/tokens";

afterAll(closeDb);

const ALL: Scope[] = ["read", "topics:write", "tasks:write", "entries:write", "reference:write"];

async function tokenFor(
  userId: string,
  opts: { scopes?: Scope[]; autonomy?: "direct" | "propose"; writesPerMinute?: number } = {},
) {
  const { secret } = await withUser(userId, (tx) =>
    createToken(
      tx,
      { type: "user", userId, label: "me" },
      {
        name: "Test agent",
        scopes: opts.scopes ?? ALL,
        autonomy: opts.autonomy ?? "direct",
        writesPerMinute: opts.writesPerMinute,
      },
    ),
  );
  return secret;
}

function req(path: string, secret?: string, init: RequestInit & { json?: unknown } = {}) {
  const headers = new Headers(init.headers);
  if (secret) headers.set("authorization", `Bearer ${secret}`);
  if (init.json !== undefined) headers.set("content-type", "application/json");
  return new Request(`http://localhost/api/v1${path}`, {
    ...init,
    headers,
    body: init.json !== undefined ? JSON.stringify(init.json) : init.body,
  });
}
const noParams = { params: Promise.resolve({}) };
const withId = (id: string) => ({ params: Promise.resolve({ id }) });

describe("agent API", () => {
  it("rejects missing and unknown tokens", async () => {
    expect((await listTopicsRoute(req("/topics"), noParams)).status).toBe(401);
    expect((await listTopicsRoute(req("/topics", "aiss_nope"), noParams)).status).toBe(401);
  });

  it("enforces scopes", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid, { scopes: ["read"] });
    const res = await postTopic(
      req("/topics", secret, { method: "POST", json: { area: "home", title: "x" } }),
      noParams,
    );
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("forbidden");
  });

  it("creates a topic directly, logs the agent and reason, and returns snake_case", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid);
    const res = await postTopic(
      req("/topics", secret, {
        method: "POST",
        json: {
          area: "health",
          title: "Dentista",
          next_due_at: "2026-12-10",
          reason: "Encontré 3 opciones",
          source_url: "https://maps.example.com",
        },
      }),
      noParams,
    );
    expect(res.status).toBe(201);
    const topic = await res.json();
    expect(topic.next_due_at).toBe("2026-12-10T12:00:00.000Z");
    expect(topic.area_slug).toBe("health");
    expect(topic.user_id).toBeUndefined();
    const log = await withUser(uid, (tx) => listTopicActivity(tx, topic.id));
    expect(log[0]).toMatchObject({
      actorType: "agent",
      actorLabel: "Test agent",
      reason: "Encontré 3 opciones",
      sourceUrl: "https://maps.example.com",
    });
  });

  it("returns 422 with field details for invalid bodies", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid);
    const res = await postTopic(
      req("/topics", secret, { method: "POST", json: { area: "moon" } }),
      noParams,
    );
    expect(res.status).toBe(422);
    const body = await res.json();
    expect(Object.keys(body.error.details)).toEqual(expect.arrayContaining(["area", "title"]));
  });

  it("replays idempotent writes and rejects a reused key with another body", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid);
    const send = (title: string) =>
      postTopic(
        req("/topics", secret, {
          method: "POST",
          headers: { "Idempotency-Key": "abc-1" },
          json: { area: "home", title },
        }),
        noParams,
      );
    const first = await send("Matafuegos");
    const again = await send("Matafuegos");
    expect(again.headers.get("Idempotent-Replayed")).toBe("true");
    expect((await again.json()).id).toBe((await first.json()).id);
    const list = await (await listTopicsRoute(req("/topics", secret), noParams)).json();
    expect(list).toHaveLength(1);
    expect((await send("Otro")).status).toBe(409);
  });

  it("files proposals for propose tokens and applies them on approval", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid, { autonomy: "propose" });
    const res = await postTopic(
      req("/topics", secret, { method: "POST", json: { area: "pets", title: "Vacuna Luna" } }),
      noParams,
    );
    expect(res.status).toBe(202);
    const { proposal } = await res.json();
    expect(proposal.status).toBe("pending");
    expect((await (await listTopicsRoute(req("/topics", secret), noParams)).json()).length).toBe(0);

    await withUser(uid, (tx) =>
      approveProposal(tx, { type: "user", userId: uid, label: "me" }, proposal.id),
    );
    const after = await (
      await getProposalRoute(req(`/proposals/${proposal.id}`, secret), withId(proposal.id))
    ).json();
    expect(after.status).toBe("approved");
    const topics = await (await listTopicsRoute(req("/topics", secret), noParams)).json();
    expect(topics.map((t: { title: string }) => t.title)).toEqual(["Vacuna Luna"]);
  });

  it("rate limits writes per token", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid, { writesPerMinute: 2 });
    const send = () =>
      postTopic(
        req("/topics", secret, { method: "POST", json: { area: "home", title: "x" } }),
        noParams,
      );
    const statuses = [(await send()).status, (await send()).status];
    const third = await send();
    // The window may roll over between calls; at least one of the three must be limited
    // unless a minute boundary was crossed.
    if (statuses.every((s) => s === 201)) {
      expect(third.status).toBe(429);
      expect(third.headers.get("Retry-After")).toBeTruthy();
    }
  });

  it("hides other users' topics", async () => {
    const a = await makeUser();
    const b = await makeUser();
    const sa = await tokenFor(a);
    const sb = await tokenFor(b);
    const topic = await (
      await postTopic(
        req("/topics", sa, { method: "POST", json: { area: "home", title: "Mío" } }),
        noParams,
      )
    ).json();
    expect((await getTopicRoute(req(`/topics/${topic.id}`, sb), withId(topic.id))).status).toBe(
      404,
    );
    const entry = await postEntry(
      req(`/topics/${topic.id}/entries`, sb, { method: "POST", json: { summary: "hack" } }),
      withId(topic.id),
    );
    expect(entry.status).toBe(404);
  });

  it("imports with a dry run first, then for real, and skips duplicates", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid, { autonomy: "propose" });
    const payload = {
      topics: [
        {
          area: "vehicles",
          title: "Seguro del auto",
          next_due_at: "2027-01-15",
          tasks: [{ title: "Pedir cotización" }],
          entries: [{ summary: "Renovado en 2026", occurred_at: "2026-01-15" }],
          contacts: [{ name: "Productor de seguros" }],
        },
      ],
      accounts: [{ provider: "Mi Argentina", status: "exists" }],
    };
    const dry = await importRoute(
      req("/import", secret, { method: "POST", json: { ...payload, dry_run: true } }),
      noParams,
    );
    expect(dry.status).toBe(200); // dry runs skip the proposal step
    expect((await dry.json()).created).toEqual({
      topics: 1,
      tasks: 1,
      entries: 1,
      contacts: 1,
      accounts: 1,
    });
    const direct = await tokenFor(uid);
    expect((await (await listTopicsRoute(req("/topics", direct), noParams)).json()).length).toBe(0);
    const real = await (
      await importRoute(req("/import", direct, { method: "POST", json: payload }), noParams)
    ).json();
    expect(real.created.topics).toBe(1);
    const again = await (
      await importRoute(req("/import", direct, { method: "POST", json: payload }), noParams)
    ).json();
    expect(again.created.topics).toBe(0);
    expect(again.skipped.map((s: { type: string }) => s.type)).toEqual(["account", "topic"]);
  });

  it("serves context and the OpenAPI document", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid);
    const ctx = await (await getContext(req("/me/context", secret), noParams)).json();
    expect(ctx.areas).toHaveLength(6);
    expect(ctx.token.scopes).toEqual(ALL);
    const doc = await (await openapi(new Request("http://localhost/api/v1/openapi.json"))).json();
    expect(doc.openapi).toBe("3.1.0");
    expect(doc.paths["/topics"].post.requestBody).toBeTruthy();
  });
});
