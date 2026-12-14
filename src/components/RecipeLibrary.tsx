"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  Search,
  Refrigerator,
  X,
  Plus,
  Sparkles,
  Heart,
  Baby,
  Clock,
  BookOpen,
  RotateCcw,
} from "lucide-react";
import { useCookbook } from "@/components/CookbookProvider";
import { RecipeCard, type FridgeMatchInfo } from "@/components/RecipeCard";
import { RECIPE_CATEGORIES } from "@/types/cookbook";
import { normalizeGermanIngredientName } from "@/lib/familyos-sync";
import { cn } from "@/lib/cn";

type QuickFilter = "all" | "thermomix" | "no_tm" | "favorites" | "kids" | "fast";

const SUGGESTED_FRIDGE_TAGS = [
  "Brokkoli",
  "Kartoffeln",
  "Sahne",
  "Spinat",
  "Tomaten",
  "Käse",
  "Eier",
  "Äpfel",
];

export function RecipeLibrary() {
  const searchParams = useSearchParams();
  const modeParam = searchParams.get("mode");
  const initialMode = modeParam === "fridge" ? "fridge" : "text";

  const { recipes, loading, toggleFavorite, mode: storageMode, resetDemoData } =
    useCookbook();

  const [prevModeParam, setPrevModeParam] = useState(modeParam);
  const [searchMode, setSearchMode] = useState<"text" | "fridge">(initialMode);

  if (modeParam !== prevModeParam) {
    setPrevModeParam(modeParam);
    setSearchMode(modeParam === "fridge" ? "fridge" : "text");
  }

  const [query, setQuery] = useState("");
  const [fridgeInput, setFridgeInput] = useState("");
  const [fridgeTags, setFridgeTags] = useState<string[]>([]);
  const [quickFilter, setQuickFilter] = useState<QuickFilter>("all");
  const [selectedCategory, setSelectedCategory] = useState<string>("Alle");

  function addFridgeTag(rawTag: string) {
    const clean = rawTag.trim();
    if (!clean) return;
    const norm = normalizeGermanIngredientName(clean);
    if (
      fridgeTags.some(
        (existing) => normalizeGermanIngredientName(existing) === norm
      )
    ) {
      setFridgeInput("");
      return;
    }
    setFridgeTags((prev) => [...prev, clean]);
    setFridgeInput("");
  }

  function removeFridgeTag(tag: string) {
    setFridgeTags((prev) => prev.filter((t) => t !== tag));
  }

  const filteredResults = useMemo(() => {
    const baseFiltered = recipes.filter((recipe) => {
      if (quickFilter === "thermomix" && !recipe.is_thermomix) return false;
      if (quickFilter === "no_tm" && recipe.is_thermomix) return false;
      if (quickFilter === "favorites" && !recipe.is_favorite) return false;
      if (quickFilter === "kids" && !recipe.is_kid_friendly) return false;
      if (
        quickFilter === "fast" &&
        (recipe.total_time_min === null || recipe.total_time_min > 30)
      ) {
        return false;
      }

      if (selectedCategory !== "Alle" && recipe.category !== selectedCategory) {
        return false;
      }

      if (searchMode === "text" && query.trim()) {
        const q = query.trim().toLowerCase();
        const haystack = [
          recipe.title,
          recipe.description ?? "",
          recipe.notes ?? "",
          recipe.category,
          recipe.source_name ?? "",
          ...recipe.tags,
          ...recipe.ingredients.map((i) => `${i.name} ${i.normalized_name}`),
        ]
          .join(" ")
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    if (searchMode === "fridge" && fridgeTags.length > 0) {
      const normalizedQueries = fridgeTags.map((t) => ({
        raw: t,
        norm: normalizeGermanIngredientName(t),
        lower: t.toLowerCase(),
      }));

      const scored: Array<{
        recipe: (typeof recipes)[number];
        fridgeMatch: FridgeMatchInfo;
      }> = [];

      for (const recipe of baseFiltered) {
        const matchedNames: string[] = [];
        for (const q of normalizedQueries) {
          const hit = recipe.ingredients.some((ing) => {
            const ingNorm = ing.normalized_name.toLowerCase();
            const ingName = ing.name.toLowerCase();
            return (
              ingNorm.includes(q.norm) ||
              q.norm.includes(ingNorm) ||
              ingName.includes(q.lower)
            );
          });
          if (hit) matchedNames.push(q.raw);
        }

        if (matchedNames.length === 0) continue;

        const missingNames = recipe.ingredients
          .filter(
            (ing) =>
              ing.scaling_type !== "to_taste" &&
              ing.scaling_type !== "fixed" &&
              !normalizedQueries.some((q) => {
                const ingNorm = ing.normalized_name.toLowerCase();
                const ingName = ing.name.toLowerCase();
                return (
                  ingNorm.includes(q.norm) ||
                  q.norm.includes(ingNorm) ||
                  ingName.includes(q.lower)
                );
              })
          )
          .map((ing) => ing.name);

        scored.push({
          recipe,
          fridgeMatch: {
            matchedCount: matchedNames.length,
            totalQueryCount: normalizedQueries.length,
            matchedNames,
            missingNames,
          },
        });
      }

      scored.sort((a, b) => {
        if (b.fridgeMatch.matchedCount !== a.fridgeMatch.matchedCount) {
          return b.fridgeMatch.matchedCount - a.fridgeMatch.matchedCount;
        }
        return a.fridgeMatch.missingNames.length - b.fridgeMatch.missingNames.length;
      });

      return scored;
    }

    return baseFiltered.map((recipe) => ({
      recipe,
      fridgeMatch: undefined,
    }));
  }, [recipes, quickFilter, selectedCategory, searchMode, query, fridgeTags]);

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Editorial Hero Header */}
      <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="heading-hero font-semibold text-[var(--ink-primary)]">
            Euer Familien-Kochbuch
          </h1>
          <p className="text-[var(--ink-secondary)] mt-1 text-base">
            Alle Lieblingsrezepte im einheitlichen Format – sauber skaliert und direkt
            bereit für den Thermomix &amp; FamilyOS.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <Link
            href="/import"
            className="min-h-[44px] px-4 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white font-semibold text-sm flex items-center gap-2 transition-colors shadow-xs"
          >
            <Sparkles className="w-4 h-4" aria-hidden="true" />
            <span>Rezept importieren</span>
          </Link>
        </div>
      </section>

      {/* Search & Fridge Mode Box */}
      <search className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-4 sm:p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Suchmodus wählen"
            className="inline-flex rounded-2xl bg-[var(--bg-subtle)] p-1 border border-[var(--border-warm)]"
          >
            <button
              type="button"
              role="tab"
              aria-selected={searchMode === "text"}
              onClick={() => setSearchMode("text")}
              className={cn(
                "min-h-[40px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer",
                searchMode === "text"
                  ? "bg-white text-[var(--ink-primary)] shadow-xs"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              )}
            >
              <Search className="w-4 h-4" aria-hidden="true" />
              <span>Rezeptsuche</span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={searchMode === "fridge"}
              onClick={() => setSearchMode("fridge")}
              className={cn(
                "min-h-[40px] px-4 rounded-xl text-sm font-semibold flex items-center gap-2 transition-colors cursor-pointer",
                searchMode === "fridge"
                  ? "bg-white text-[var(--tm-sage)] shadow-xs"
                  : "text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
              )}
            >
              <Refrigerator className="w-4 h-4" aria-hidden="true" />
              <span>Was habe ich im Kühlschrank?</span>
            </button>
          </div>

          <span className="text-xs font-medium text-[var(--ink-secondary)] tabular-nums">
            {filteredResults.length}{" "}
            {filteredResults.length === 1 ? "Rezept" : "Rezepte"} gefunden
          </span>
        </div>

        {searchMode === "text" ? (
          <div className="relative">
            <label htmlFor="recipe-text-search" className="visually-hidden">
              Nach Rezepttitel, Zutat, Tag oder Notiz suchen
            </label>
            <Search
              className="w-5 h-5 text-[var(--ink-secondary)] absolute left-4 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="recipe-text-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Suchen nach Titel, Zutat, Tag oder Notiz (z. B. Auflauf, Brokkoli, Tomaten)…"
              autoCorrect="off"
              spellCheck={false}
              className="w-full min-h-[48px] pl-11 pr-10 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/60 text-[var(--ink-primary)] placeholder:text-[var(--ink-secondary)]/75"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                aria-label="Suche leeren"
                className="absolute right-2 top-1/2 -translate-y-1/2 min-w-[36px] min-h-[36px] rounded-xl flex items-center justify-center text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] cursor-pointer"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-3">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addFridgeTag(fridgeInput);
              }}
              className="flex flex-col sm:flex-row gap-2"
            >
              <div className="relative flex-1">
                <label htmlFor="fridge-ingredient-input" className="visually-hidden">
                  Zutat aus dem Kühlschrank hinzufügen
                </label>
                <input
                  id="fridge-ingredient-input"
                  type="text"
                  value={fridgeInput}
                  onChange={(e) => setFridgeInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                      e.preventDefault();
                      addFridgeTag(fridgeInput);
                    }
                  }}
                  placeholder="Vorhandene Zutat eingeben (z. B. Brokkoli, Sahne, Kartoffeln)…"
                  className="w-full min-h-[48px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/60 text-[var(--ink-primary)]"
                />
              </div>
              <button
                type="submit"
                className="min-h-[48px] px-5 rounded-2xl bg-[var(--tm-sage)] hover:bg-[#23583D] text-white font-semibold text-sm flex items-center justify-center gap-2 cursor-pointer"
              >
                <Plus className="w-4 h-4" aria-hidden="true" />
                <span>Hinzufügen</span>
              </button>
            </form>

            {fridgeTags.length > 0 && (
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs font-semibold text-[var(--ink-secondary)]">
                  Im Kühlschrank:
                </span>
                {fridgeTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => removeFridgeTag(tag)}
                    aria-label={`${tag} entfernen`}
                    className="inline-flex items-center gap-1.5 min-h-[36px] px-3 rounded-full bg-[var(--tm-sage)] text-white text-sm font-medium cursor-pointer"
                  >
                    <span>{tag}</span>
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => setFridgeTags([])}
                  className="text-xs font-semibold text-[var(--ink-secondary)] underline hover:text-[var(--ink-primary)] ml-1 cursor-pointer"
                >
                  Alle löschen
                </button>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-xs text-[var(--ink-secondary)] mr-1">
                Schnellauswahl:
              </span>
              {SUGGESTED_FRIDGE_TAGS.map((item) => {
                const isActive = fridgeTags.some(
                  (t) =>
                    normalizeGermanIngredientName(t) ===
                    normalizeGermanIngredientName(item)
                );
                return (
                  <button
                    key={item}
                    type="button"
                    onClick={() =>
                      isActive ? removeFridgeTag(item) : addFridgeTag(item)
                    }
                    className={cn(
                      "px-2.5 py-1 rounded-full text-xs font-medium border transition-colors cursor-pointer",
                      isActive
                        ? "bg-[var(--tm-sage-soft)] border-[var(--tm-sage)] text-[var(--tm-sage)]"
                        : "bg-[var(--bg-canvas)] border-[var(--border-warm)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                    )}
                  >
                    + {item}
                  </button>
                );
              })}
            </div>
          </div>
        )}

        {/* 1-Click Filter Chips */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t border-[var(--border-warm)]/70">
          {(
            [
              { id: "all", label: "Alle", icon: BookOpen },
              { id: "thermomix", label: "Thermomix", icon: Sparkles },
              { id: "no_tm", label: "Ohne TM", icon: null },
              { id: "favorites", label: "Favoriten", icon: Heart },
              { id: "kids", label: "Kind-tauglich", icon: Baby },
              { id: "fast", label: "Schnell <30 Min.", icon: Clock },
            ] as const
          ).map((chip) => {
            const Icon = chip.icon;
            const active = quickFilter === chip.id;
            return (
              <button
                key={chip.id}
                type="button"
                aria-pressed={active}
                onClick={() => setQuickFilter(chip.id)}
                className={cn(
                  "min-h-[38px] px-3.5 rounded-full text-xs sm:text-sm font-semibold border flex items-center gap-1.5 transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--ink-primary)] border-[var(--ink-primary)] text-white"
                    : "bg-[var(--bg-canvas)] border-[var(--border-warm)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
                )}
              >
                {Icon && <Icon className="w-3.5 h-3.5" aria-hidden="true" />}
                <span>{chip.label}</span>
              </button>
            );
          })}

          <div className="ml-auto flex items-center gap-2">
            <label htmlFor="category-filter" className="text-xs font-semibold text-[var(--ink-secondary)]">
              Kategorie:
            </label>
            <select
              id="category-filter"
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              className="min-h-[38px] px-3 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-canvas)] text-xs sm:text-sm font-medium text-[var(--ink-primary)]"
            >
              <option value="Alle">Alle Kategorien</option>
              {RECIPE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>
        </div>
      </search>

      {/* Recipe Grid */}
      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {[1, 2, 3].map((idx) => (
            <div
              key={idx}
              className="h-80 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] animate-pulse"
            />
          ))}
        </div>
      ) : filteredResults.length === 0 ? (
        <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-10 text-center space-y-3">
          <p className="font-editorial text-xl font-semibold text-[var(--ink-primary)]">
            Keine passenden Rezepte gefunden
          </p>
          <p className="text-sm text-[var(--ink-secondary)] max-w-md mx-auto">
            Passe deine Filter oder Suchbegriffe an oder importiere ein neues Rezept per
            Link, Text oder Foto.
          </p>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => {
                setQuery("");
                setFridgeTags([]);
                setQuickFilter("all");
                setSelectedCategory("Alle");
              }}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-canvas)] text-sm font-semibold cursor-pointer"
            >
              Filter zurücksetzen
            </button>
            {storageMode === "demo" && (
              <button
                type="button"
                onClick={resetDemoData}
                className="min-h-[44px] px-4 rounded-xl border border-[var(--border-warm)] text-sm font-medium text-[var(--ink-secondary)] flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>Beispiel-Rezepte wiederherstellen</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {filteredResults.map(({ recipe, fridgeMatch }, idx) => (
            <RecipeCard
              key={recipe.id}
              recipe={recipe}
              priority={idx < 2}
              fridgeMatch={fridgeMatch}
              onToggleFavorite={toggleFavorite}
            />
          ))}
        </div>
      )}
    </div>
  );
}
