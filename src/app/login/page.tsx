"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { BookOpen, ShieldAlert, ArrowRight } from "lucide-react";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

function LoginContent() {
  const searchParams = useSearchParams();
  const errorParam = searchParams.get("error");
  const nextPath = searchParams.get("next") || "/";
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (errorParam === "unauthorized") {
      return "Dieses Google-Konto ist leider nicht für dieses Familien-Kochbuch freigeschaltet.";
    }
    if (errorParam === "auth_failed") {
      return "Die Anmeldung mit Google konnte nicht abgeschlossen werden. Bitte versuche es erneut.";
    }
    return null;
  });

  const supabase = createSupabaseBrowserClient();

  async function handleGoogleSignIn() {
    if (!supabase) {
      return;
    }
    setLoading(true);
    setErrorMessage(null);
    const redirectTo =
      nextPath && nextPath !== "/"
        ? `${window.location.origin}/auth/callback?next=${encodeURIComponent(nextPath)}`
        : `${window.location.origin}/auth/callback`;
    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
      },
    });
    if (error) {
      setErrorMessage("Google-Login konnte nicht gestartet werden: " + error.message);
      setLoading(false);
    }
  }

  return (
    <main className="min-h-[100dvh] flex items-center justify-center p-4 bg-[var(--bg-canvas)]">
      <div className="w-full max-w-md rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-8 shadow-sm">
        <div className="flex items-center gap-3 mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[var(--brand-terracotta-soft)] text-[var(--brand-terracotta)] flex items-center justify-center">
            <BookOpen className="w-6 h-6" aria-hidden="true" />
          </div>
          <div>
            <h1 className="font-editorial text-2xl font-semibold text-[var(--ink-primary)]">
              Unser Kochbuch
            </h1>
            <p className="text-sm text-[var(--ink-secondary)]">
              Privates Familien-Kochbuch &amp; FamilyOS
            </p>
          </div>
        </div>

        <p className="text-[var(--ink-secondary)] text-base mb-6 leading-relaxed">
          Melde dich mit demselben Google-Konto wie bei <strong>FamilyOS</strong> an, um
          Rezepte gemeinsam zu pflegen und Zutaten direkt auf eure Einkaufsliste zu
          übertragen.
        </p>

        {errorMessage && (
          <div
            role="alert"
            className="mb-6 rounded-2xl border border-red-200 bg-[var(--danger-red-soft)] p-4 text-sm text-[var(--danger-red)] flex items-start gap-3"
          >
            <ShieldAlert className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
            <span>{errorMessage}</span>
          </div>
        )}

        {supabase ? (
          <button
            type="button"
            onClick={handleGoogleSignIn}
            disabled={loading}
            className="w-full min-h-[52px] rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white font-semibold text-base px-6 py-3 flex items-center justify-center gap-3 transition-colors disabled:opacity-60 cursor-pointer"
          >
            <span>{loading ? "Weiterleitung zu Google..." : "Mit Google anmelden"}</span>
            <ArrowRight className="w-5 h-5" aria-hidden="true" />
          </button>
        ) : (
          <div className="space-y-4">
            <div className="rounded-2xl bg-[var(--bg-subtle)] border border-[var(--border-warm)] p-4 text-sm text-[var(--ink-secondary)]">
              Supabase ist noch nicht über Umgebungsvariablen verbunden. Die App läuft aktuell
              im lokalen Vorschau-Modus.
            </div>
            <Link
              href="/"
              className="w-full min-h-[52px] rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white font-semibold text-base px-6 py-3 flex items-center justify-center gap-2 transition-colors"
            >
              <span>Zum Kochbuch</span>
              <ArrowRight className="w-5 h-5" aria-hidden="true" />
            </Link>
          </div>
        )}
      </div>
    </main>
  );
}

export default function LoginPage() {
  return (
    <Suspense
      fallback={
        <main className="min-h-[100dvh] flex items-center justify-center p-4 bg-[var(--bg-canvas)]">
          <div className="text-[var(--ink-secondary)]">Anmeldeseite wird geladen…</div>
        </main>
      }
    >
      <LoginContent />
    </Suspense>
  );
}
