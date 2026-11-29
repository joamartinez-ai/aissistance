import { POST as chooseRoute } from "@/app/api/v1/topics/[id]/blocks/[key]/choose/route";
import { PUT as putBlockRoute } from "@/app/api/v1/topics/[id]/blocks/[key]/route";
import { GET as getTopicRoute } from "@/app/api/v1/topics/[id]/route";
import { POST as postTopic } from "@/app/api/v1/topics/route";
import { noParams, req, tokenFor } from "@/test/api";
import { makeUser } from "@/test/helpers";
import type { Scope } from "@aissistance/core";
import { afterAll, describe, expect, it } from "vitest";
import { closeDb, withUser } from "../db/client";
import { listTopicContacts } from "../repo/reference";

afterAll(closeDb);

const SCOPES: Scope[] = ["read", "topics:write", "blocks:write"];
const at = (id: string, key: string) => ({ params: Promise.resolve({ id, key }) });

async function setup(autonomy: "direct" | "propose" = "direct") {
  const uid = await makeUser();
  const secret = await tokenFor(uid, { scopes: SCOPES, autonomy });
  const direct = autonomy === "direct" ? secret : await tokenFor(uid, { scopes: SCOPES });
  const topic = await (
    await postTopic(
      req("/topics", direct, { method: "POST", json: { area: "health", title: "Dentista" } }),
      noParams,
    )
  ).json();
  return { uid, secret, topicId: topic.id as string };
}

const put = (secret: string, topicId: string, key: string, json: unknown) =>
  putBlockRoute(
    req(`/topics/${topicId}/blocks/${key}`, secret, { method: "PUT", json }),
    at(topicId, key),
  );

const options = {
  type: "options_list",
  title: "Dentistas cerca",
  data: {
    criteria: ["Cubre OSDE", "A menos de 3 km"],
    items: [
      {
        key: "sonrisa",
        rank: 1,
        why: "Turnos esta semana",
        provider: {
          name: "Clínica Sonrisa",
          phone: "+54 11 4444-5555",
          actions: [
            { kind: "whatsapp", label: "WhatsApp", target: "+54 9 11 5555-6666" },
            { kind: "web", label: "Sacar turno", target: "https://sonrisa.example.com/turnos" },
          ],
        },
      },
      { key: "dental-sur", provider: { name: "Dental Sur" } },
    ],
  },
};

describe("blocks API", () => {
  it("puts a block, normalises action targets, and shows it on the topic", async () => {
    const { secret, topicId } = await setup();
    const res = await put(secret, topicId, "opciones", options);
    expect(res.status).toBe(200);
    const block = await res.json();
    expect(block.type).toBe("options_list");
    const actions = block.data.items[0].provider.actions;
    expect(actions[0].target).toBe("https://wa.me/5491155556666");
    expect(actions[1].target).toBe("https://sonrisa.example.com/turnos");

    // PUT with the same key replaces the block instead of adding another one.
    await put(secret, topicId, "opciones", { ...options, title: "Dentistas (actualizado)" });
    const topic = await (
      await getTopicRoute(req(`/topics/${topicId}`, secret), at(topicId, ""))
    ).json();
    expect(topic.blocks).toHaveLength(1);
    expect(topic.blocks[0].title).toBe("Dentistas (actualizado)");
  });

  it("rejects unknown types, unsafe links and malformed data with 422", async () => {
    const { secret, topicId } = await setup();
    expect((await put(secret, topicId, "x", { type: "iframe", data: {} })).status).toBe(422);
    const unsafe = await put(secret, topicId, "x", {
      type: "action_buttons",
      data: { actions: [{ kind: "web", label: "Click", target: "javascript:alert(1)" }] },
    });
    expect(unsafe.status).toBe(422);
    const body = await unsafe.json();
    expect(JSON.stringify(body.error.details)).toContain("data");
    const noItems = await put(secret, topicId, "x", {
      type: "options_list",
      data: { items: [] },
    });
    expect(noItems.status).toBe(422);
  });

  it("chooses an option and saves the provider as a linked contact", async () => {
    const { uid, secret, topicId } = await setup();
    await put(secret, topicId, "opciones", options);
    const res = await chooseRoute(
      req(`/topics/${topicId}/blocks/opciones/choose`, secret, {
        method: "POST",
        json: { item_key: "sonrisa" },
      }),
      at(topicId, "opciones"),
    );
    expect(res.status).toBe(200);
    expect((await res.json()).data.chosen_key).toBe("sonrisa");
    const linked = await withUser(uid, (tx) => listTopicContacts(tx, topicId));
    expect(linked.map((c) => c.name)).toEqual(["Clínica Sonrisa"]);

    const missing = await chooseRoute(
      req(`/topics/${topicId}/blocks/opciones/choose`, secret, {
        method: "POST",
        json: { item_key: "nope" },
      }),
      at(topicId, "opciones"),
    );
    expect(missing.status).toBe(404);
  });

  it("files block writes as proposals for propose tokens", async () => {
    const { secret, topicId } = await setup("propose");
    const res = await put(secret, topicId, "nota", { type: "note", data: { text: "Hola" } });
    expect(res.status).toBe(202);
    expect((await res.json()).proposal.status).toBe("pending");
  });
});
