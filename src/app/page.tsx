import React, { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { RecipeLibrary } from "@/components/RecipeLibrary";

export default function HomePage() {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 text-[var(--ink-secondary)]">
            Kochbuch wird geladen…
          </div>
        }
      >
        <RecipeLibrary />
      </Suspense>
    </AppShell>
  );
}
