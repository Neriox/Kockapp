import React, { Suspense } from "react";
import { CookModeView } from "@/components/CookModeView";

async function CookPageLoader({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ servings?: string }>;
}) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const parsedServings = sp.servings ? Number(sp.servings) : undefined;
  const initialServings =
    parsedServings && Number.isFinite(parsedServings) && parsedServings > 0
      ? Math.round(parsedServings)
      : undefined;

  return <CookModeView recipeId={id} initialServings={initialServings} />;
}

export default function CookPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ servings?: string }>;
}) {
  return (
    <Suspense
      fallback={
        <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--ink-secondary)]">
          Kochmodus wird geladen…
        </div>
      }
    >
      <CookPageLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}
