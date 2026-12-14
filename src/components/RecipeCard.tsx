"use client";

import React from "react";
import Link from "next/link";
import { Clock, Heart, Baby, Flame, CheckCircle2, ChefHat } from "lucide-react";
import type { CookbookRecipeWithDetails } from "@/types/cookbook";
import { cn } from "@/lib/cn";

export interface FridgeMatchInfo {
  matchedCount: number;
  totalQueryCount: number;
  matchedNames: string[];
  missingNames: string[];
}

interface RecipeCardProps {
  recipe: CookbookRecipeWithDetails;
  priority?: boolean;
  fridgeMatch?: FridgeMatchInfo;
  onToggleFavorite: (id: string) => void;
}

export function RecipeCard({
  recipe,
  priority = false,
  fridgeMatch,
  onToggleFavorite,
}: RecipeCardProps) {
  return (
    <article className="group relative flex flex-col rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] overflow-hidden shadow-xs hover:shadow-md transition-shadow">
      <Link
        href={`/recipes/${recipe.id}`}
        className="relative aspect-[4/3] w-full bg-[var(--bg-subtle)] overflow-hidden block"
      >
        {recipe.image_url ? (
          <img
            src={recipe.image_url}
            alt={recipe.title}
            width={800}
            height={600}
            fetchPriority={priority ? "high" : undefined}
            loading={priority ? undefined : "lazy"}
            className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
          />
        ) : (
          <div className="w-full h-full flex flex-col items-center justify-center text-[var(--ink-secondary)] gap-2">
            <ChefHat className="w-10 h-10 opacity-45" aria-hidden="true" />
            <span className="text-xs font-medium">Kein Foto hinterlegt</span>
          </div>
        )}

        <div className="absolute top-3 left-3 flex flex-wrap gap-1.5 pr-12">
          {recipe.is_thermomix && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#1F4E37]/92 text-white backdrop-blur-xs">
              Thermomix
            </span>
          )}
          {recipe.total_time_min !== null && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-[#231C16]/80 text-white backdrop-blur-xs tabular-nums">
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{recipe.total_time_min} Min.</span>
            </span>
          )}
        </div>
      </Link>

      <button
        type="button"
        onClick={() => onToggleFavorite(recipe.id)}
        aria-label={
          recipe.is_favorite
            ? `${recipe.title} aus Favoriten entfernen`
            : `${recipe.title} als Favorit markieren`
        }
        aria-pressed={recipe.is_favorite}
        className={cn(
          "absolute top-2.5 right-2.5 min-w-[44px] min-h-[44px] rounded-full flex items-center justify-center backdrop-blur-sm transition-colors cursor-pointer",
          recipe.is_favorite
            ? "bg-[var(--brand-terracotta)] text-white shadow-sm"
            : "bg-white/90 text-[var(--ink-primary)] hover:bg-white shadow-xs"
        )}
      >
        <Heart
          className={cn("w-5 h-5", recipe.is_favorite && "fill-current")}
          aria-hidden="true"
        />
      </button>

      <div className="p-4 sm:p-5 flex-1 flex flex-col gap-2.5">
        <div className="flex items-center gap-2 text-xs font-semibold text-[var(--ink-secondary)]">
          <span>{recipe.category}</span>
          {recipe.is_kid_friendly && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-amber-50 text-amber-800 border border-amber-200">
              <Baby className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Kind-tauglich</span>
            </span>
          )}
        </div>

        <h2 className="font-editorial text-lg sm:text-xl font-semibold text-[var(--ink-primary)] leading-snug">
          <Link
            href={`/recipes/${recipe.id}`}
            className="hover:text-[var(--brand-terracotta)] transition-colors"
          >
            {recipe.title}
          </Link>
        </h2>

        {recipe.description && (
          <p className="text-sm text-[var(--ink-secondary)] line-clamp-2 leading-relaxed">
            {recipe.description}
          </p>
        )}

        {fridgeMatch && (
          <div className="mt-1 rounded-2xl bg-[var(--tm-sage-soft)] border border-[#2E6F4E]/20 p-3 text-xs space-y-1">
            <div className="font-semibold text-[var(--tm-sage)] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {fridgeMatch.matchedCount} von {fridgeMatch.totalQueryCount} gesuchten
                Zutaten passen
              </span>
            </div>
            {fridgeMatch.missingNames.length > 0 && (
              <p className="text-[var(--ink-secondary)] line-clamp-2">
                <strong>Fehlt noch:</strong>{" "}
                {fridgeMatch.missingNames.slice(0, 4).join(", ")}
                {fridgeMatch.missingNames.length > 4
                  ? ` (+${fridgeMatch.missingNames.length - 4} weitere)`
                  : ""}
              </p>
            )}
          </div>
        )}

        <div className="mt-auto pt-2 flex items-center justify-between gap-2 text-xs text-[var(--ink-secondary)] border-t border-[var(--border-warm)]/70">
          <div className="flex flex-wrap gap-1">
            {recipe.tags.slice(0, 2).map((tag) => (
              <span
                key={tag}
                className="px-2 py-0.5 rounded-lg bg-[var(--bg-subtle)] text-[var(--ink-secondary)] font-medium"
              >
                {tag}
              </span>
            ))}
          </div>
          {recipe.cooked_count > 0 && (
            <span className="inline-flex items-center gap-1 font-medium shrink-0 tabular-nums">
              <Flame className="w-3.5 h-3.5 text-[var(--brand-terracotta)]" aria-hidden="true" />
              <span>{recipe.cooked_count}× gekocht</span>
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
