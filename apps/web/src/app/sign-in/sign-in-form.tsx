"use client";

import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { useI18n } from "@/lib/i18n/client";
import { signIn, type SignInState } from "./actions";

export function SignInForm() {
  const { t } = useI18n();
  const [state, action, pending] = useActionState<SignInState, FormData>(signIn, { error: null });
  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-3">
      <Label htmlFor="email">{t.auth.email}</Label>
      {/* Email and password are Latin-script input: keep them LTR inside the RTL page. */}
      <Input id="email" name="email" type="email" autoComplete="username" dir="ltr" required />
      <Label htmlFor="password">{t.auth.password}</Label>
      <Input id="password" name="password" type="password" autoComplete="current-password" dir="ltr" required />
      {state.error ? <p role="alert" className="text-sm text-destructive">{state.error}</p> : null}
      <Button type="submit" disabled={pending}>{pending ? t.auth.submitting : t.auth.submit}</Button>
    </form>
  );
}
