"use client";

import { createTokenAction, saveProfileAction } from "@/app/(app)/settings-actions";
import { m } from "@/i18n";
import type { FormState } from "@/lib/forms";
import { SCOPES } from "@aissistance/core";
import { useActionState } from "react";
import { ActionForm, FieldError, SubmitButton } from "./action-form";
import { Card, Input, Label, Select } from "./ui";

export function TokenForm() {
  const [state, action] = useActionState<FormState, FormData>(createTokenAction, {});
  return (
    <>
      {state.data?.secret && (
        <Card className="mb-4 border-accent">
          <p className="text-sm font-medium">{m.settings.secretTitle}</p>
          <code className="mt-2 block break-all rounded bg-line/50 p-2 text-sm select-all">
            {state.data.secret}
          </code>
        </Card>
      )}
      <form action={action} className="space-y-4" key={state.data?.secret ?? "new"}>
        {state.message && <p className="text-sm text-danger">{state.message}</p>}
        <div className="grid gap-4 sm:grid-cols-[2fr_1fr]">
          <div>
            <Label htmlFor="tname">{m.settings.name}</Label>
            <Input id="tname" name="name" placeholder={m.settings.namePlaceholder} maxLength={80} />
            {state.errors?.name && <p className="mt-1 text-xs text-danger">{state.errors.name}</p>}
          </div>
          <div>
            <Label htmlFor="wpm">{m.settings.writesPerMinute}</Label>
            <Input
              id="wpm"
              name="writes_per_minute"
              type="number"
              min={1}
              max={1000}
              defaultValue={60}
            />
          </div>
        </div>
        <fieldset>
          <legend className="mb-1 text-sm font-medium">{m.settings.scopes}</legend>
          <div className="grid gap-1 sm:grid-cols-2">
            {SCOPES.map((s) => (
              <label key={s} className="flex items-center gap-2 text-sm">
                <input type="checkbox" name="scopes" value={s} defaultChecked />
                {m.settings.scopeLabels[s]} <code className="text-xs text-muted">{s}</code>
              </label>
            ))}
          </div>
          {state.errors?.scopes && (
            <p className="mt-1 text-xs text-danger">{state.errors.scopes}</p>
          )}
        </fieldset>
        <div>
          <Label htmlFor="autonomy">{m.settings.autonomy}</Label>
          <Select id="autonomy" name="autonomy" defaultValue="propose">
            <option value="propose">{m.settings.autonomies.propose}</option>
            <option value="direct">{m.settings.autonomies.direct}</option>
          </Select>
        </div>
        <SubmitButton>{m.settings.create}</SubmitButton>
      </form>
    </>
  );
}

export function ProfileForm({ name, timezone }: { name: string; timezone: string }) {
  return (
    <ActionForm
      action={saveProfileAction}
      className="grid gap-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end"
    >
      <div>
        <Label htmlFor="pname">{m.settings.nameLabel}</Label>
        <Input id="pname" name="name" defaultValue={name} maxLength={80} />
      </div>
      <div>
        <Label htmlFor="tz">{m.settings.timezone}</Label>
        <Input id="tz" name="timezone" defaultValue={timezone} />
        <FieldError name="timezone" />
      </div>
      <SubmitButton variant="ghost">{m.common.save}</SubmitButton>
    </ActionForm>
  );
}
