import { GET as listMetricsRoute, POST as postMetrics } from "@/app/api/v1/metrics/route";
import { GET as getPlaybookRoute } from "@/app/api/v1/playbooks/[slug]/route";
import { GET as listPlaybooksRoute } from "@/app/api/v1/playbooks/route";
import { GET as getTopicRoute, PATCH as patchTopic } from "@/app/api/v1/topics/[id]/route";
import { POST as postTopic } from "@/app/api/v1/topics/route";
import { noParams, req, tokenFor, withId } from "@/test/api";
import { makeUser } from "@/test/helpers";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, withUser } from "../db/client";
import { metricSeries } from "../repo/metrics";

afterAll(closeDb);

const slug = (s: string) => ({ params: Promise.resolve({ slug: s }) });

describe("playbooks API", () => {
  it("lists playbooks and serves one with its instructions", async () => {
    const secret = await tokenFor(await makeUser(), { scopes: ["read"] });
    const list = await (await listPlaybooksRoute(req("/playbooks", secret), noParams)).json();
    expect(list.map((p: { slug: string }) => p.slug)).toContain("specialist-appointment");
    expect(list[0].instructions).toBeUndefined();
    const one = await (
      await getPlaybookRoute(req("/playbooks/vehicle-renewals", secret), slug("vehicle-renewals"))
    ).json();
    expect(one.instructions).toContain("Vehicle renewals");
    expect((await getPlaybookRoute(req("/playbooks/nope", secret), slug("nope"))).status).toBe(404);
  });

  it("applies a playbook's cycle and reminders, and merges attributes", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid, { scopes: ["read", "topics:write"] });
    const bad = await postTopic(
      req("/topics", secret, {
        method: "POST",
        json: { area: "health", title: "x", playbook_slug: "does-not-exist" },
      }),
      noParams,
    );
    expect(bad.status).toBe(422);
    const topic = await (
      await postTopic(
        req("/topics", secret, {
          method: "POST",
          json: {
            area: "health",
            title: "Dermatólogo",
            playbook_slug: "specialist-appointment",
            attributes: { specialty: "Dermatología" },
          },
        }),
        noParams,
      )
    ).json();
    expect(topic.recurrence_rule).toBe("FREQ=YEARLY");
    await patchTopic(
      req(`/topics/${topic.id}`, secret, {
        method: "PATCH",
        json: { attributes: { coverage_plan: "OSDE 310", specialty: null } },
      }),
      withId(topic.id),
    );
    const full = await (
      await getTopicRoute(req(`/topics/${topic.id}`, secret), withId(topic.id))
    ).json();
    expect(full.attributes).toEqual({ coverage_plan: "OSDE 310" });
    expect(
      full.reminders
        .map((r: { lead_days: number }) => r.lead_days)
        .sort((a: number, b: number) => a - b),
    ).toEqual([1, 7, 30]);
  });
});

describe("metrics API", () => {
  it("saves one or many metrics and replaces the same key and period", async () => {
    const uid = await makeUser();
    const secret = await tokenFor(uid, { scopes: ["read", "metrics:write"] });
    const post = (json: unknown) =>
      postMetrics(req("/metrics", secret, { method: "POST", json }), noParams);
    expect(
      (await post({ key: "spend.total", label: "Gastos", period: "2026-10", value: 700000 }))
        .status,
    ).toBe(200);
    const batch = await post({
      metrics: [
        {
          key: "spend.total",
          label: "Gastos",
          period: "2026-11",
          value: 812000,
          breakdown: [
            { label: "Super", value: 1 },
            { label: "Alquiler", value: 400000 },
          ],
        },
        { key: "income.total", label: "Ingresos", period: "2026-11", value: 1500000 },
      ],
    });
    expect(batch.status).toBe(200);
    await post({ key: "spend.total", label: "Gastos", period: "2026-11", value: 800000 });
    expect((await post({ key: "Spend", label: "x", period: "2026-13", value: 1 })).status).toBe(
      422,
    );

    const listed = await (
      await listMetricsRoute(req("/metrics?key=spend.total", secret), noParams)
    ).json();
    expect(listed.map((m: { period: string; value: number }) => [m.period, m.value])).toEqual([
      ["2026-11", 800000],
      ["2026-10", 700000],
    ]);
    const series = await withUser(uid, (tx) => metricSeries(tx));
    const spend = series.find((s) => s.key === "spend.total");
    expect(spend?.points.map((p) => p.period)).toEqual(["2026-11", "2026-10"]);
  });
});
