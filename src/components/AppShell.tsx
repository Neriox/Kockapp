"use client";

import React, { Suspense, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BookOpen,
  PlusCircle,
  Sparkles,
  ShoppingCart,
  Refrigerator,
  LogOut,
  Info,
} from "lucide-react";
import { useCookbook } from "@/components/CookbookProvider";
import { DemoShoppingListDrawer } from "@/components/DemoShoppingListDrawer";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { cn } from "@/lib/cn";

function DesktopNavLinks() {
  const pathname = usePathname();
  return (
    <nav aria-label="Hauptnavigation" className="hidden md:flex items-center gap-1.5">
      <Link
        href="/"
        className={cn(
          "px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors min-h-[40px] flex items-center gap-2",
          pathname === "/"
            ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
            : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--ink-primary)]"
        )}
      >
        <BookOpen className="w-4 h-4" aria-hidden="true" />
        <span>Rezepte</span>
      </Link>

      <Link
        href="/?mode=fridge"
        className="px-3.5 py-2 rounded-xl text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--ink-primary)] transition-colors min-h-[40px] flex items-center gap-2"
      >
        <Refrigerator className="w-4 h-4" aria-hidden="true" />
        <span>Kühlschrank</span>
      </Link>

      <Link
        href="/import"
        className={cn(
          "px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors min-h-[40px] flex items-center gap-2",
          pathname === "/import"
            ? "bg-[var(--brand-terracotta-soft)] text-[var(--brand-terracotta)]"
            : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--ink-primary)]"
        )}
      >
        <Sparkles className="w-4 h-4" aria-hidden="true" />
        <span>KI-Import</span>
      </Link>

      <Link
        href="/recipes/new"
        className={cn(
          "px-3.5 py-2 rounded-xl text-sm font-semibold transition-colors min-h-[40px] flex items-center gap-2",
          pathname === "/recipes/new"
            ? "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
            : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)]/70 hover:text-[var(--ink-primary)]"
        )}
      >
        <PlusCircle className="w-4 h-4" aria-hidden="true" />
        <span>Neues Rezept</span>
      </Link>
    </nav>
  );
}

function MobileNavLinks() {
  const pathname = usePathname();
  return (
    <div className="grid grid-cols-4 h-16">
      <Link
        href="/"
        className={cn(
          "flex flex-col items-center justify-center gap-1 text-[11px] font-semibold",
          pathname === "/"
            ? "text-[var(--brand-terracotta)]"
            : "text-[var(--ink-secondary)]"
        )}
      >
        <BookOpen className="w-5 h-5" aria-hidden="true" />
        <span>Rezepte</span>
      </Link>

      <Link
        href="/?mode=fridge"
        className="flex flex-col items-center justify-center gap-1 text-[11px] font-semibold text-[var(--ink-secondary)]"
      >
        <Refrigerator className="w-5 h-5" aria-hidden="true" />
        <span>Kühlschrank</span>
      </Link>

      <Link
        href="/import"
        className={cn(
          "flex flex-col items-center justify-center gap-1 text-[11px] font-semibold",
          pathname === "/import"
            ? "text-[var(--brand-terracotta)]"
            : "text-[var(--ink-secondary)]"
        )}
      >
        <Sparkles className="w-5 h-5" aria-hidden="true" />
        <span>Importieren</span>
      </Link>

      <Link
        href="/recipes/new"
        className={cn(
          "flex flex-col items-center justify-center gap-1 text-[11px] font-semibold",
          pathname === "/recipes/new"
            ? "text-[var(--brand-terracotta)]"
            : "text-[var(--ink-secondary)]"
        )}
      >
        <PlusCircle className="w-5 h-5" aria-hidden="true" />
        <span>Neu</span>
      </Link>
    </div>
  );
}

export function AppShell({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const { mode, demoShoppingList } = useCookbook();
  const [shoppingDrawerOpen, setShoppingDrawerOpen] = useState(false);
  const [bannerDismissed, setBannerDismissed] = useState(false);

  const openShoppingCount = demoShoppingList.filter((i) => !i.completed).length;

  async function handleSignOut() {
    const supabase = createSupabaseBrowserClient();
    if (supabase) {
      await supabase.auth.signOut();
      router.push("/login");
      router.refresh();
    }
  }

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      <a href="#main-content" className="skip-link visually-hidden">
        Zum Hauptinhalt springen
      </a>

      <header className="sticky top-0 z-30 border-b border-[var(--border-warm)] bg-[var(--bg-canvas)]/92 backdrop-blur-md pt-safe">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
          <Link
            href="/"
            className="flex items-center gap-2.5 font-editorial text-xl font-semibold text-[var(--ink-primary)] tracking-tight shrink-0"
          >
            <span className="w-9 h-9 rounded-xl bg-[var(--brand-terracotta)] text-white flex items-center justify-center shadow-xs">
              <BookOpen className="w-5 h-5" aria-hidden="true" />
            </span>
            <span>Unser Kochbuch</span>
          </Link>

          <Suspense fallback={<div className="hidden md:flex h-10 w-80" />}>
            <DesktopNavLinks />
          </Suspense>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setShoppingDrawerOpen(true)}
              className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-semibold text-[var(--ink-primary)] flex items-center gap-2 transition-colors cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4 text-[var(--brand-terracotta)]" aria-hidden="true" />
              <span className="hidden sm:inline">Einkaufsliste</span>
              {mode === "demo" && openShoppingCount > 0 && (
                <span className="inline-flex items-center justify-center min-w-[22px] h-[22px] px-1.5 rounded-full bg-[var(--brand-terracotta)] text-white text-xs font-bold tabular-nums">
                  {openShoppingCount}
                </span>
              )}
            </button>

            {mode === "supabase" && (
              <button
                type="button"
                onClick={handleSignOut}
                aria-label="Abmelden"
                title="Abmelden"
                className="min-w-[44px] min-h-[44px] rounded-xl border border-[var(--border-warm)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-[var(--ink-secondary)] flex items-center justify-center cursor-pointer"
              >
                <LogOut className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        </div>
      </header>

      {mode === "demo" && !bannerDismissed && (
        <div className="bg-[var(--bg-subtle)] border-b border-[var(--border-warm)]">
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-2 flex items-center justify-between gap-3 text-xs sm:text-sm text-[var(--ink-secondary)]">
            <div className="flex items-center gap-2">
              <Info className="w-4 h-4 shrink-0 text-[var(--brand-terracotta)]" aria-hidden="true" />
              <span>
                <strong>Vorschau-Modus aktiv:</strong> Alle Änderungen &amp; Einkaufslisten-Merges
                laufen lokal im Browser. Mit{" "}
                <code className="px-1 py-0.5 rounded bg-white/80 text-[var(--ink-primary)]">
                  .env.local
                </code>{" "}
                verbindet sich die App live mit FamilyOS Supabase &amp; Gemini.
              </span>
            </div>
            <button
              type="button"
              onClick={() => setBannerDismissed(true)}
              className="text-xs font-semibold underline shrink-0 hover:text-[var(--ink-primary)] cursor-pointer"
            >
              Ausblenden
            </button>
          </div>
        </div>
      )}

      <main id="main-content" tabIndex={-1} className="flex-1 pb-24 md:pb-12">
        {children}
      </main>

      {/* Mobile Bottom Navigation */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-0 inset-x-0 z-30 border-t border-[var(--border-warm)] bg-[var(--bg-surface)]/95 backdrop-blur-md pb-safe"
      >
        <Suspense fallback={<div className="h-16" />}>
          <MobileNavLinks />
        </Suspense>
      </nav>

      <DemoShoppingListDrawer
        open={shoppingDrawerOpen}
        onClose={() => setShoppingDrawerOpen(false)}
      />
    </div>
  );
}
