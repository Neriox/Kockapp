"use client";

import React, { Suspense, use } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useCookbook } from "@/components/CookbookProvider";
import { RecipeEditorForm } from "@/components/RecipeEditorForm";

function EditRecipeContent({ recipeId }: { recipeId: string }) {
  const { getRecipe, loading } = useCookbook();
  const recipe = getRecipe(recipeId);

  if (loading && !recipe) {
    return (
      <div className="max-w-4xl mx-auto px-4 py-10 text-[var(--ink-secondary)]">
        Rezeptdaten werden geladen…
      </div>
    );
  }

  if (!recipe) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-editorial text-2xl font-semibold">Rezept nicht gefunden</h1>
        <Link
          href="/"
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-2xl bg-[var(--brand-terracotta)] text-white font-semibold text-sm"
        >
          Zurück zum Kochbuch
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      <div className="space-y-2">
        <Link
          href={`/recipes/${recipe.id}`}
          className="inline-flex items-center gap-2 min-h-[40px] px-3 -ml-3 rounded-xl text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Zurück zum Rezept</span>
        </Link>
        <h1 className="heading-hero font-semibold text-[var(--ink-primary)]">
          Rezept bearbeiten
        </h1>
        <p className="text-[var(--ink-secondary)]">{recipe.title}</p>
      </div>

      <RecipeEditorForm
        mode="edit"
        recipeId={recipe.id}
        initialData={{
          title: recipe.title,
          description: recipe.description,
          image_url: recipe.image_url,
          source_url: recipe.source_url,
          source_name: recipe.source_name,
          base_servings: recipe.base_servings,
          prep_time_min: recipe.prep_time_min,
          total_time_min: recipe.total_time_min,
          is_thermomix: recipe.is_thermomix,
          category: recipe.category,
          tags: recipe.tags,
          notes: recipe.notes,
          is_favorite: recipe.is_favorite,
          is_kid_friendly: recipe.is_kid_friendly,
          ingredients: recipe.ingredients,
          steps: recipe.steps,
        }}
      />
    </div>
  );
}

function EditRecipeLoader({ params }: { params: Promise<{ id: string }> }) {
  const { id } = use(params);
  return <EditRecipeContent recipeId={id} />;
}

export default function EditRecipePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <AppShell>
      <Suspense
        fallback={
          <div className="max-w-4xl mx-auto px-4 py-10 text-[var(--ink-secondary)]">
            Editor wird geladen…
          </div>
        }
      >
        <EditRecipeLoader params={params} />
      </Suspense>
    </AppShell>
  );
}
