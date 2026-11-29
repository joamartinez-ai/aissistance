import { Button, Card, ErrorText, Input, Label } from "@/components/ui";
import { m } from "@/i18n";
import Link from "next/link";
import { verifyCodeAction } from "../actions";

type Search = Promise<{ error?: keyof typeof m.login.errors; email?: string }>;

export default async function VerifyPage({ searchParams }: { searchParams: Search }) {
  const { error, email = "" } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <h1 className="text-2xl font-semibold">{m.login.title}</h1>
      <p className="mb-6 text-sm text-muted">
        {m.login.sentTo} <strong className="text-ink">{email}</strong>
      </p>
      <Card>
        <form action={verifyCodeAction} className="space-y-4">
          <input type="hidden" name="email" value={email} />
          <div>
            <Label htmlFor="code">{m.login.codeLabel}</Label>
            <Input
              id="code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              pattern="[0-9 ]{6,7}"
              maxLength={7}
              required
              autoFocus
              className="text-center text-xl tracking-[0.5em]"
            />
            <ErrorText>{error ? m.login.errors[error] : null}</ErrorText>
          </div>
          <Button type="submit" className="w-full">
            {m.login.verify}
          </Button>
        </form>
      </Card>
      <Link href="/login" className="mt-4 text-center text-sm text-muted underline">
        {m.login.otherEmail}
      </Link>
    </main>
  );
}
