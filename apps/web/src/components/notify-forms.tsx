"use client";

import {
  calendarRotateAction,
  createReminderAction,
  saveNotifyPrefsAction,
  sendTestNotificationAction,
  telegramLinkAction,
} from "@/app/(app)/notify-actions";
import { m } from "@/i18n";
import type { FormState } from "@/lib/forms";
import { NOTIFY_CHANNELS } from "@aissistance/core";
import { useActionState } from "react";
import { ActionForm, FieldError, SubmitButton } from "./action-form";
import { Card, Input, Label, Select } from "./ui";

const HOURS = Array.from({ length: 24 }, (_, h) => h);

export function ReminderAddForm({ topicId }: { topicId: string }) {
  return (
    <ActionForm
      action={createReminderAction}
      resetOnSuccess
      className="grid items-end gap-2 sm:grid-cols-[auto_auto_1fr_auto]"
    >
      <input type="hidden" name="topic_id" value={topicId} />
      <input type="hidden" name="return_topic_id" value={topicId} />
      <div>
        <Label htmlFor="lead_days">{m.reminders.daysBefore}</Label>
        <Input id="lead_days" name="lead_days" type="number" min={0} max={365} className="w-28" />
      </div>
      <div>
        <Label htmlFor="remind_at">{m.reminders.orAt}</Label>
        <Input id="remind_at" name="remind_at" type="datetime-local" />
      </div>
      <div>
        <Label htmlFor="rnote">{m.reminders.note}</Label>
        <Input id="rnote" name="note" maxLength={500} />
      </div>
      <SubmitButton variant="ghost">{m.reminders.add}</SubmitButton>
      <div className="sm:col-span-4">
        <FieldError name="lead_days" />
        <FieldError name="remind_at" />
      </div>
    </ActionForm>
  );
}

export function NotifyPrefsForm({
  channels,
  leadDays,
  hour,
  telegramLinked,
}: {
  channels: string[];
  leadDays: number[];
  hour: number;
  telegramLinked: boolean;
}) {
  return (
    <ActionForm action={saveNotifyPrefsAction} className="space-y-4">
      <fieldset>
        <legend className="mb-1 text-sm font-medium">{m.notify.channels}</legend>
        <div className="flex flex-wrap gap-4">
          {NOTIFY_CHANNELS.map((c) => (
            <label key={c} className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="notify_channels"
                value={c}
                defaultChecked={channels.includes(c)}
                disabled={c === "telegram" && !telegramLinked}
              />
              {m.reminders.channels[c]}
            </label>
          ))}
        </div>
      </fieldset>
      <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
        <div>
          <Label htmlFor="default_lead_days">{m.notify.leadDays}</Label>
          <Input
            id="default_lead_days"
            name="default_lead_days"
            defaultValue={leadDays.join(", ")}
          />
          <FieldError name="default_lead_days" />
        </div>
        <div>
          <Label htmlFor="notify_hour">{m.notify.hour}</Label>
          <Select id="notify_hour" name="notify_hour" defaultValue={String(hour)}>
            {HOURS.map((h) => (
              <option key={h} value={h}>
                {`${String(h).padStart(2, "0")}:00`}
              </option>
            ))}
          </Select>
        </div>
      </div>
      <SubmitButton>{m.notify.save}</SubmitButton>
    </ActionForm>
  );
}

export function TestNotificationButton() {
  const [state, action] = useActionState<FormState>(sendTestNotificationAction, {});
  return (
    <form action={action} className="flex flex-wrap items-center gap-3">
      <SubmitButton variant="ghost">{m.notify.test}</SubmitButton>
      {state.data?.result && <span className="text-sm text-muted">{state.data.result}</span>}
    </form>
  );
}

export function TelegramLinkButton({ botUsername }: { botUsername: string }) {
  const [state, action] = useActionState<FormState>(telegramLinkAction, {});
  const code = state.data?.code;
  return (
    <div>
      <form action={action}>
        <SubmitButton variant="ghost">{m.notify.telegramLink}</SubmitButton>
      </form>
      {code && (
        <Card className="mt-3 border-accent">
          <p className="text-sm">{m.notify.telegramSteps(code)}</p>
          <a
            href={`https://t.me/${botUsername}?start=${code}`}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2 inline-block text-sm text-accent underline"
          >
            {m.notify.telegramOpen} (@{botUsername})
          </a>
        </Card>
      )}
    </div>
  );
}

export function CalendarButton({ enabled }: { enabled: boolean }) {
  const [state, action] = useActionState<FormState>(calendarRotateAction, {});
  return (
    <div>
      {state.data?.url && (
        <Card className="mb-3 border-accent">
          <p className="text-sm font-medium">{m.notify.calendarCopy}</p>
          <code className="mt-2 block break-all rounded bg-line/50 p-2 text-sm select-all">
            {state.data.url}
          </code>
        </Card>
      )}
      <form action={action}>
        <SubmitButton variant="ghost">
          {enabled || state.data?.url ? m.notify.calendarRotate : m.notify.calendarCreate}
        </SubmitButton>
      </form>
    </div>
  );
}
