import { Button, Card, ErrorText, Input, Label } from "@/components/ui";
import { m } from "@/i18n";
import { sendCodeAction } from "./actions";

type Search = Promise<{ error?: keyof typeof m.login.errors; email?: string }>;

export default async function LoginPage({ searchParams }: { searchParams: Search }) {
  const { error, email } = await searchParams;
  return (
    <main className="mx-auto flex min-h-dvh max-w-sm flex-col justify-center px-4">
      <h1 className="text-2xl font-semibold">{m.app.name}</h1>
      <p className="mb-6 text-sm text-muted">{m.app.tagline}</p>
      <Card>
        <form action={sendCodeAction} className="space-y-4">
          <div>
            <Label htmlFor="email">{m.login.emailLabel}</Label>
            <Input
              id="email"
              name="email"
              type="email"
              autoComplete="email"
              required
              defaultValue={email}
              placeholder={m.login.emailPlaceholder}
            />
            <ErrorText>{error ? m.login.errors[error] : null}</ErrorText>
          </div>
          <Button type="submit" className="w-full">
            {m.login.send}
          </Button>
        </form>
      </Card>
    </main>
  );
}
