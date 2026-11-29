"use client";

import { createTopicAction, updateTopicAction } from "@/app/(app)/actions";
import { m } from "@/i18n";
import { AREA_SLUGS, RULE_PRESETS, TOPIC_STATUSES, parseRule } from "@aissistance/core";
import Link from "next/link";
import { ActionForm, FieldError, SubmitButton } from "./action-form";
import { Card, Input, Label, Select, Textarea } from "./ui";

export type TopicFormValues = {
  id?: string;
  area: string;
  title?: string;
  notes?: string | null;
  status?: string;
  tags?: string[];
  next_due_at?: string;
  last_done_at?: string;
  recurrence_rule?: string | null;
  recurrence_anchor?: string;
};

function describe(rule: string) {
  const r = parseRule(rule);
  return m.recurrence.describe(r.freq, r.interval);
}

export function TopicForm({ values, cancelHref }: { values: TopicFormValues; cancelHref: string }) {
  const editing = Boolean(values.id);
  const isPreset =
    !values.recurrence_rule || (RULE_PRESETS as readonly string[]).includes(values.recurrence_rule);
  return (
    <Card>
      <ActionForm action={editing ? updateTopicAction : createTopicAction} className="space-y-4">
        {editing && <input type="hidden" name="id" value={values.id} />}
        <div>
          <Label htmlFor="title">{m.topic.title}</Label>
          <Input id="title" name="title" defaultValue={values.title} required maxLength={200} />
          <FieldError name="title" />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="area">{m.topic.area}</Label>
            <Select id="area" name="area" defaultValue={values.area}>
              {AREA_SLUGS.map((a) => (
                <option key={a} value={a}>
                  {m.areas[a]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="status">{m.topic.status}</Label>
            <Select id="status" name="status" defaultValue={values.status ?? "active"}>
              {TOPIC_STATUSES.map((s) => (
                <option key={s} value={s}>
                  {m.topic.statuses[s]}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="next_due_at">{m.topic.nextDue}</Label>
            <Input
              id="next_due_at"
              name="next_due_at"
              type="date"
              defaultValue={values.next_due_at}
            />
            <FieldError name="next_due_at" />
          </div>
          {editing && (
            <div>
              <Label htmlFor="last_done_at">{m.topic.lastDone}</Label>
              <Input
                id="last_done_at"
                name="last_done_at"
                type="date"
                defaultValue={values.last_done_at}
              />
            </div>
          )}
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <div>
            <Label htmlFor="recurrence_preset">{m.recurrence.label}</Label>
            <Select
              id="recurrence_preset"
              name="recurrence_preset"
              defaultValue={isPreset ? (values.recurrence_rule ?? "") : ""}
            >
              <option value="">{m.recurrence.none}</option>
              {RULE_PRESETS.map((r) => (
                <option key={r} value={r}>
                  {describe(r)}
                </option>
              ))}
            </Select>
          </div>
          <div>
            <Label htmlFor="recurrence_anchor">{m.recurrence.anchor}</Label>
            <Select
              id="recurrence_anchor"
              name="recurrence_anchor"
              defaultValue={values.recurrence_anchor ?? "completion"}
            >
              <option value="completion">{m.recurrence.anchors.completion}</option>
              <option value="schedule">{m.recurrence.anchors.schedule}</option>
            </Select>
          </div>
          <div className="sm:col-span-2">
            <Label htmlFor="recurrence_custom">{m.recurrence.custom}</Label>
            <Input
              id="recurrence_custom"
              name="recurrence_custom"
              defaultValue={isPreset ? "" : (values.recurrence_rule ?? "")}
              placeholder="FREQ=MONTHLY;INTERVAL=4"
            />
            <p className="mt-1 text-xs text-muted">{m.recurrence.customHint}</p>
            <FieldError name="recurrence_rule" />
          </div>
        </div>
        <div>
          <Label htmlFor="tags">
            {m.topic.tags} <span className="font-normal text-muted">({m.topic.tagsHint})</span>
          </Label>
          <Input id="tags" name="tags" defaultValue={values.tags?.join(", ")} />
          <FieldError name="tags" />
        </div>
        <div>
          <Label htmlFor="notes">{m.topic.notes}</Label>
          <Textarea id="notes" name="notes" rows={4} defaultValue={values.notes ?? ""} />
        </div>
        <div className="flex items-center gap-3">
          <SubmitButton>{m.common.save}</SubmitButton>
          <Link href={cancelHref} className="text-sm text-muted underline">
            {m.common.cancel}
          </Link>
        </div>
      </ActionForm>
    </Card>
  );
}
