"use server";

import { redirect } from "next/navigation";
import { supabaseAuth } from "@/lib/auth/supabase";
import { getI18n } from "@/lib/i18n/server";

// Email + password sign-in against Supabase Auth (P1.4, #347). Accounts are created by an admin
// (`just auth-user human …`); there is no public signup. The error never says whether the email
// exists. These two actions are the only server actions that run without a session (allowlisted in
// src/lib/auth/auth-boundary.test.ts).
export type SignInState = { error: string | null };

export async function signIn(_prev: SignInState, formData: FormData): Promise<SignInState> {
  const email = String(formData.get("email") ?? "").trim();
  const password = String(formData.get("password") ?? "");
  const { t } = await getI18n(); // display language only (#391), not identity
  if (!email || !password) return { error: t.auth.missingFields };
  const { error } = await (await supabaseAuth()).auth.signInWithPassword({ email, password });
  if (error) return { error: t.auth.failed };
  redirect("/");
}

export async function signOut(): Promise<void> {
  await (await supabaseAuth()).auth.signOut();
  redirect("/sign-in");
}
