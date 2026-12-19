import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useState, type FormEvent } from "react";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Sign in — Raahi" },
      { name: "description", content: "Sign in to Raahi to hear spoken connection alerts." },
      { property: "og:title", content: "Sign in — Raahi" },
      { property: "og:description", content: "Sign in to Raahi to hear spoken connection alerts." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

function friendly(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login")) return "That email and password don't match an account.";
  if (m.includes("not confirmed")) return "Open the link in the email we sent you first, then sign in.";
  if (m.includes("already registered")) return "That email already has an account. Sign in instead.";
  if (m.includes("password")) return "Use a password of at least 6 characters.";
  return "That didn't work. Check your details and try again.";
}

function AuthPage() {
  const navigate = useNavigate();
  const [mode, setMode] = useState<"signin" | "signup">("signin");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error: failure } = await supabase.auth.signInWithPassword({ email, password });
        if (failure) return setError(friendly(failure.message));
        await navigate({ to: "/" });
      } else {
        const { data, error: failure } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin },
        });
        if (failure) return setError(friendly(failure.message));
        if (data.session) await navigate({ to: "/" });
        else setNotice("Check your email and open the link we sent, then sign in here.");
      }
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="flex min-h-screen items-center justify-center px-4 py-10">
      <div className="bg-card border-border w-full max-w-sm rounded-2xl border p-6">
        <p className="text-primary text-sm font-semibold tracking-wide">RAAHI</p>
        <h1 className="mt-1 text-2xl font-semibold">
          {mode === "signin" ? "Sign in" : "Create your account"}
        </h1>
        <p className="text-muted-foreground mt-1 text-sm">
          The same account works here and in the Raahi phone app.
        </p>
        <form onSubmit={submit} className="mt-6 space-y-4">
          <div className="space-y-2">
            <Label htmlFor="email">Email</Label>
            <Input
              id="email"
              type="email"
              autoComplete="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
            />
          </div>
          <div className="space-y-2">
            <Label htmlFor="password">Password</Label>
            <Input
              id="password"
              type="password"
              autoComplete={mode === "signin" ? "current-password" : "new-password"}
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {error}
            </p>
          ) : null}
          {notice ? (
            <p role="status" className="text-safe text-sm">
              {notice}
            </p>
          ) : null}
          <Button type="submit" size="lg" className="w-full" disabled={busy}>
            {busy ? "Please wait…" : mode === "signin" ? "Sign in" : "Create account"}
          </Button>
        </form>
        <button
          type="button"
          className="text-primary mt-4 text-sm underline-offset-4 hover:underline"
          onClick={() => {
            setMode(mode === "signin" ? "signup" : "signin");
            setError(null);
            setNotice(null);
          }}
        >
          {mode === "signin" ? "New here? Create an account" : "Have an account? Sign in"}
        </button>
        <div className="mt-6">
          <Link to="/" className="text-muted-foreground text-sm underline-offset-4 hover:underline">
            Back to your trip
          </Link>
        </div>
      </div>
    </main>
  );
}
