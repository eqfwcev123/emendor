"use client";

import { useEffect, useState } from "react";
import { isExtensionCallback } from "@/lib/app-url";
import { publicSupabase } from "@/lib/supabase/browser";

export default function ExtensionHandoffPage() {
  const [error, setError] = useState("");

  useEffect(() => {
    const callback = new URLSearchParams(window.location.search).get("callback") ?? "";
    if (!isExtensionCallback(callback)) {
      setError("This page hands a session to the Emendor extension.");
      return;
    }
    const supabase = publicSupabase();
    if (!supabase) {
      setError("Add Supabase keys before the extension can sign in.");
      return;
    }
    void supabase.auth.getSession().then(({ data }) => {
      const session = data.session;
      if (!session) {
        window.location.replace(`/login?source=extension&callback=${encodeURIComponent(callback)}`);
        return;
      }
      const hash = new URLSearchParams({
        access_token: session.access_token,
        refresh_token: session.refresh_token,
        expires_at: String(session.expires_at ?? 0),
      });
      window.location.replace(`${callback}#${hash.toString()}`);
    });
  }, []);

  return (
    <main className="page">
      <h1>Returning to the extension</h1>
      {error ? <p className="error">{error}</p> : <p>Sign-in is handing the session back to Chrome.</p>}
    </main>
  );
}
