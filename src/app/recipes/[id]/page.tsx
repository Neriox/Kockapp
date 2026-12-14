import React, { Suspense } from "react";
import { AppShell } from "@/components/AppShell";
import { RecipeDetailView } from "@/components/RecipeDetailView";

async function RecipeDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  return <RecipeDetailView recipeId={id} />;
}

export default function RecipeDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 text-[var(--ink-secondary)]">
            Rezept wird geladen…
          </div>
        }
      >
        <RecipeDetailLoader params={params} />
      </Suspense>
    </AppShell>
  );
}
