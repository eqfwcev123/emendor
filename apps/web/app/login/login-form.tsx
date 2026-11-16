"use client";

import { useState } from "react";
import { isExtensionCallback, safeNextPath } from "@/lib/app-url";
import { publicSupabase } from "@/lib/supabase/browser";

export function LoginForm({ source, callback, next }: { source: string; callback: string; next: string }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [pending, setPending] = useState(false);

  const supabase = publicSupabase();
  const extensionHandoff = source === "extension" && isExtensionCallback(callback);
  const destination = extensionHandoff
    ? `/auth/extension?callback=${encodeURIComponent(callback)}`
    : safeNextPath(next);

  async function afterSession() {
    window.location.assign(destination);
  }

  async function signIn(event: React.FormEvent) {
    event.preventDefault();
    if (!supabase) return;
    setPending(true);
    setError("");
    const { error: signInError } = await supabase.auth.signInWithPassword({ email, password });
    setPending(false);
    if (signInError) {
      setError(signInError.message);
      return;
    }
    await afterSession();
  }

  async function createAccount() {
    if (!supabase) return;
    setPending(true);
    setError("");
    setMessage("");
    const { data, error: signUpError } = await supabase.auth.signUp({
      email,
      password,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`,
      },
    });
    setPending(false);
    if (signUpError) {
      setError(signUpError.message);
      return;
    }
    if (data.session) {
      await afterSession();
      return;
    }
    setMessage("Check your email to confirm the account.");
  }

  async function emailLink() {
    if (!supabase) return;
    setPending(true);
    setError("");
    const { error: otpError } = await supabase.auth.signInWithOtp({
      email,
      options: {
        emailRedirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`,
      },
    });
    setPending(false);
    if (otpError) {
      setError(otpError.message);
      return;
    }
    setMessage("Check your email for the sign-in link.");
  }

  async function google() {
    if (!supabase) return;
    setError("");
    const { error: oauthError } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo: `${window.location.origin}/auth/callback?next=${encodeURIComponent(destination)}`,
      },
    });
    if (oauthError) setError(oauthError.message);
  }

  if (!supabase) {
    return (
      <p className="note">
        Add Supabase keys to <code>apps/web/.env.local</code> to sign in. Local clipping in the extension still works.
      </p>
    );
  }

  return (
    <form className="stack" onSubmit={signIn}>
      <label>
        Email
        <input
          type="email"
          autoComplete="email"
          value={email}
          required
          onChange={(event) => setEmail(event.target.value)}
        />
      </label>
      <label>
        Password
        <input
          type="password"
          autoComplete="current-password"
          value={password}
          minLength={6}
          required
          onChange={(event) => setPassword(event.target.value)}
        />
      </label>
      {error ? <p className="error">{error}</p> : null}
      {message ? <p className="note">{message}</p> : null}
      <div className="row">
        <button className="button" type="submit" disabled={pending}>
          Sign in
        </button>
        <button className="button quiet" type="button" disabled={pending} onClick={createAccount}>
          Create account
        </button>
      </div>
      <div className="row">
        <button className="button quiet" type="button" disabled={pending} onClick={emailLink}>
          Email me a link
        </button>
        <button className="button quiet" type="button" disabled={pending} onClick={google}>
          Continue with Google
        </button>
      </div>
    </form>
  );
}
