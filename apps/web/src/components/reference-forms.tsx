"use client";

import { saveAccountAction, saveContactAction } from "@/app/(app)/actions";
import { m } from "@/i18n";
import { ACCOUNT_STATUSES } from "@aissistance/core";
import { ActionForm, FieldError, SubmitButton } from "./action-form";
import { Input, Label, Select, Textarea } from "./ui";

export function AccountForm() {
  return (
    <ActionForm action={saveAccountAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor="provider">{m.accounts.provider}</Label>
        <Input id="provider" name="provider" placeholder="Mi Argentina, OSDE, AFIP..." />
        <FieldError name="provider" />
      </div>
      <div>
        <Label htmlFor="username_hint">{m.accounts.usernameHint}</Label>
        <Input id="username_hint" name="username_hint" autoComplete="off" />
      </div>
      <div>
        <Label htmlFor="url">{m.accounts.url}</Label>
        <Input id="url" name="url" type="url" placeholder="https://" />
        <FieldError name="url" />
      </div>
      <div>
        <Label htmlFor="status">{m.accounts.status}</Label>
        <Select id="status" name="status">
          {ACCOUNT_STATUSES.map((s) => (
            <option key={s} value={s}>
              {m.accounts.statuses[s]}
            </option>
          ))}
        </Select>
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="notes">{m.accounts.notes}</Label>
        <Textarea id="notes" name="notes" rows={2} />
        <FieldError name="notes" />
      </div>
      <div>
        <SubmitButton>{m.common.save}</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function ContactForm() {
  return (
    <ActionForm action={saveContactAction} resetOnSuccess className="grid gap-3 sm:grid-cols-2">
      <div>
        <Label htmlFor="name">{m.contacts.name}</Label>
        <Input id="name" name="name" />
        <FieldError name="name" />
      </div>
      <div>
        <Label htmlFor="specialty">{m.contacts.specialty}</Label>
        <Input id="specialty" name="specialty" />
      </div>
      <div>
        <Label htmlFor="phone">{m.contacts.phone}</Label>
        <Input id="phone" name="phone" type="tel" />
      </div>
      <div>
        <Label htmlFor="email">{m.contacts.email}</Label>
        <Input id="email" name="email" type="email" />
        <FieldError name="email" />
      </div>
      <div>
        <Label htmlFor="url">{m.contacts.url}</Label>
        <Input id="url" name="url" type="url" placeholder="https://" />
        <FieldError name="url" />
      </div>
      <div>
        <Label htmlFor="address">{m.contacts.address}</Label>
        <Input id="address" name="address" />
      </div>
      <div className="sm:col-span-2">
        <Label htmlFor="cnotes">{m.contacts.notes}</Label>
        <Textarea id="cnotes" name="notes" rows={2} />
      </div>
      <div>
        <SubmitButton>{m.common.save}</SubmitButton>
      </div>
    </ActionForm>
  );
}
