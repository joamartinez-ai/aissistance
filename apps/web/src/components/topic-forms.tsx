"use client";

import { createDocumentAction, createEntryAction, createTaskAction } from "@/app/(app)/actions";
import { m } from "@/i18n";
import { ActionForm, FieldError, SubmitButton } from "./action-form";
import { Input, Label, Select, Textarea } from "./ui";

export function TaskAddForm({ topicId }: { topicId: string }) {
  return (
    <ActionForm
      action={createTaskAction}
      resetOnSuccess
      className="grid items-start gap-2 sm:grid-cols-[1fr_auto_auto_auto]"
    >
      <input type="hidden" name="topic_id" value={topicId} />
      <div>
        <Input
          name="title"
          placeholder={m.topic.newTask}
          aria-label={m.task.title}
          maxLength={300}
        />
        <FieldError name="title" />
      </div>
      <Input name="due_at" type="date" aria-label={m.task.due} />
      <Select name="assignee" aria-label={m.task.assignee}>
        <option value="user">{m.task.assignees.user}</option>
        <option value="agent">{m.task.assignees.agent}</option>
      </Select>
      <SubmitButton variant="ghost">{m.common.add}</SubmitButton>
    </ActionForm>
  );
}

export function EntryForm({ topicId, today }: { topicId: string; today: string }) {
  return (
    <ActionForm action={createEntryAction} resetOnSuccess className="space-y-3">
      <input type="hidden" name="topic_id" value={topicId} />
      <div>
        <Label htmlFor="summary">{m.topic.entrySummary}</Label>
        <Textarea id="summary" name="summary" rows={2} maxLength={2000} />
        <FieldError name="summary" />
      </div>
      <div className="grid gap-3 sm:grid-cols-3">
        <div>
          <Label htmlFor="kind">{m.topic.entryKind}</Label>
          <Select id="kind" name="kind" defaultValue="note">
            {Object.entries(m.entryKinds).map(([k, v]) => (
              <option key={k} value={k}>
                {v}
              </option>
            ))}
          </Select>
        </div>
        <div>
          <Label htmlFor="occurred_at">{m.topic.entryDate}</Label>
          <Input id="occurred_at" name="occurred_at" type="date" defaultValue={today} />
          <FieldError name="occurred_at" />
        </div>
        <div>
          <Label htmlFor="link_url">{m.topic.linkUrl}</Label>
          <Input id="link_url" name="link_url" type="url" placeholder="https://" />
          <FieldError name="link_url" />
        </div>
      </div>
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" name="completes_cycle" />
        {m.topic.entryCompletes}
      </label>
      <SubmitButton>{m.common.save}</SubmitButton>
    </ActionForm>
  );
}

export function DocumentForm({ topicId }: { topicId: string }) {
  return (
    <ActionForm
      action={createDocumentAction}
      resetOnSuccess
      className="grid gap-2 sm:grid-cols-[1fr_1fr_auto_auto]"
    >
      <input type="hidden" name="topic_id" value={topicId} />
      <div>
        <Input name="title" placeholder={m.topic.docTitle} aria-label={m.topic.docTitle} />
        <FieldError name="title" />
      </div>
      <div>
        <Input name="url" type="url" placeholder="https://" aria-label={m.topic.docUrl} />
        <FieldError name="url" />
      </div>
      <Input name="expires_at" type="date" aria-label={m.topic.docExpires} />
      <SubmitButton variant="ghost">{m.common.add}</SubmitButton>
    </ActionForm>
  );
}
