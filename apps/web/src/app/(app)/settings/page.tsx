import { calendarDisableAction, telegramUnlinkAction } from "@/app/(app)/notify-actions";
import { revokeTokenAction } from "@/app/(app)/settings-actions";
import { ConfirmButton } from "@/components/action-form";
import {
  CalendarButton,
  NotifyPrefsForm,
  TelegramLinkButton,
  TestNotificationButton,
} from "@/components/notify-forms";
import { ProfileForm, TokenForm } from "@/components/settings-forms";
import { Badge, Card, SectionTitle } from "@/components/ui";
import { m } from "@/i18n";
import { formatDateTime } from "@/lib/format";
import { requireUser } from "@/server/auth/current-user";
import { withUser } from "@/server/db/client";
import { env } from "@/server/env";
import { getNotifySettings } from "@/server/repo/reminders";
import { listTokenActivity, listTokens } from "@/server/repo/tokens";
import Link from "next/link";

export default async function SettingsPage() {
  const user = await requireUser();
  const tz = user.timezone;
  const notify = await withUser(user.id, (tx) => getNotifySettings(tx, user.id));
  const { TELEGRAM_BOT_USERNAME, TELEGRAM_BOT_TOKEN } = env();
  const tokens = await withUser(user.id, async (tx) => {
    const rows = await listTokens(tx);
    return Promise.all(
      rows.map(async (t) => ({ ...t, recent: await listTokenActivity(tx, t.id, 5) })),
    );
  });
  return (
    <>
      <h1 className="text-2xl font-semibold">{m.settings.title}</h1>

      <SectionTitle>{m.settings.profile}</SectionTitle>
      <Card>
        <ProfileForm name={user.name ?? ""} timezone={user.timezone} />
      </Card>

      <SectionTitle>{m.notify.title}</SectionTitle>
      <p className="mb-3 text-sm text-muted">{m.notify.intro}</p>
      <Card>
        <NotifyPrefsForm
          channels={notify.notifyChannels}
          leadDays={notify.defaultLeadDays}
          hour={notify.notifyHour}
          telegramLinked={notify.telegramLinked}
        />
        <div className="mt-4 border-t border-line pt-4">
          <TestNotificationButton />
        </div>
      </Card>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <Card>
          <p className="font-medium">{m.notify.telegram}</p>
          {notify.telegramLinked ? (
            <div className="mt-2 flex items-center gap-3 text-sm">
              <Badge tone="ok">{m.notify.telegramLinked}</Badge>
              <form action={telegramUnlinkAction}>
                <button type="submit" className="text-muted underline">
                  {m.notify.telegramUnlink}
                </button>
              </form>
            </div>
          ) : TELEGRAM_BOT_TOKEN && TELEGRAM_BOT_USERNAME ? (
            <div className="mt-2">
              <TelegramLinkButton botUsername={TELEGRAM_BOT_USERNAME} />
            </div>
          ) : (
            <p className="mt-2 text-sm text-muted">{m.notify.telegramMissing}</p>
          )}
        </Card>
        <Card>
          <p className="font-medium">{m.notify.calendar}</p>
          <p className="mt-1 mb-3 text-sm text-muted">{m.notify.calendarIntro}</p>
          {notify.calendarEnabled && (
            <p className="mb-2 text-sm">
              <Badge tone="ok">{m.notify.calendarActive}</Badge>
            </p>
          )}
          <CalendarButton enabled={notify.calendarEnabled} />
          {notify.calendarEnabled && (
            <form action={calendarDisableAction} className="mt-2">
              <button type="submit" className="text-sm text-muted underline">
                {m.notify.calendarDisable}
              </button>
            </form>
          )}
        </Card>
      </div>

      <SectionTitle
        action={
          <Link href="/docs/api" className="text-sm underline">
            {m.settings.apiDocs}
          </Link>
        }
      >
        {m.settings.tokensTitle}
      </SectionTitle>
      <p className="mb-3 text-sm text-muted">{m.settings.tokensIntro}</p>
      <Card>
        <TokenForm />
      </Card>

      <ul className="mt-4 space-y-3">
        {tokens.map((t) => (
          <li key={t.id}>
            <Card className={t.revokedAt ? "opacity-60" : ""}>
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="font-medium">
                    {t.name} <code className="text-xs text-muted">{t.tokenPrefix}…</code>
                  </p>
                  <p className="text-xs text-muted">
                    {m.settings.autonomies[t.autonomy as keyof typeof m.settings.autonomies]} ·{" "}
                    {m.settings.lastUsed}:{" "}
                    {t.lastUsedAt ? formatDateTime(t.lastUsedAt, tz) : m.settings.never} ·{" "}
                    {t.requestCount} {m.settings.requests}
                  </p>
                </div>
                {t.revokedAt ? (
                  <Badge>{m.settings.revoked}</Badge>
                ) : (
                  <form action={revokeTokenAction}>
                    <input type="hidden" name="id" value={t.id} />
                    <ConfirmButton message={m.common.confirmDelete}>
                      {m.settings.revoke}
                    </ConfirmButton>
                  </form>
                )}
              </div>
              <div className="mt-2 flex flex-wrap gap-1">
                {t.scopes.map((s) => (
                  <Badge key={s}>{s}</Badge>
                ))}
              </div>
              {t.recent.length > 0 && (
                <ul className="mt-3 space-y-1 text-xs text-muted">
                  {t.recent.map((a) => (
                    <li key={a.id}>
                      {formatDateTime(a.createdAt, tz)} · {m.activity.actions[a.action] ?? a.action}
                      {typeof a.diff.title === "string" ? `: ${a.diff.title}` : ""}
                    </li>
                  ))}
                </ul>
              )}
            </Card>
          </li>
        ))}
      </ul>
    </>
  );
}
