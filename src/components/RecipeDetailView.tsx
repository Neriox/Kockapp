"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Clock,
  Heart,
  Baby,
  Edit3,
  Trash2,
  ExternalLink,
  ShoppingCart,
  Play,
  AlertTriangle,
  Info,
  Minus,
  Plus,
  StickyNote,
  Check,
  ChefHat,
  Timer,
  Flame,
} from "lucide-react";
import { useCookbook } from "@/components/CookbookProvider";
import { useToast } from "@/components/ToastProvider";
import { ThermomixBadgeBar } from "@/components/ThermomixBadgeBar";
import { ShoppingListModal } from "@/components/ShoppingListModal";
import { ModalDialog } from "@/components/ModalDialog";
import {
  checkMixtopfOverflow,
  formatThermomixTime,
  scaleIngredient,
  scaleIngredientsList,
  type ScaledIngredient,
} from "@/lib/scaling";
import { cn } from "@/lib/cn";

const QUICK_SERVINGS = [2, 4, 6, 8, 10];

export function RecipeDetailView({ recipeId }: { recipeId: string }) {
  const router = useRouter();
  const {
    getRecipe,
    loading,
    toggleFavorite,
    toggleKidFriendly,
    saveNotes,
    deleteRecipe,
  } = useCookbook();
  const { showToast } = useToast();

  const recipe = getRecipe(recipeId);

  const [servingsOverride, setServingsOverride] = useState<number | null>(null);
  const [shoppingOpen, setShoppingOpen] = useState(false);
  const [deleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const [editingNotes, setEditingNotes] = useState(false);
  const [notesDraft, setNotesDraft] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [openRoundingTipId, setOpenRoundingTipId] = useState<string | null>(null);

  const targetServings = servingsOverride ?? recipe?.base_servings ?? 4;

  const scaledIngredients = useMemo(() => {
    if (!recipe) return [];
    return scaleIngredientsList(
      recipe.ingredients,
      recipe.base_servings,
      targetServings
    );
  }, [recipe, targetServings]);

  const mixtopfWarning = useMemo(() => {
    if (!recipe) return null;
    return checkMixtopfOverflow(
      recipe.is_thermomix,
      recipe.base_servings,
      targetServings,
      scaledIngredients
    );
  }, [recipe, targetServings, scaledIngredients]);

  // Zutaten nach Gruppen ordnen (Reihenfolge beibehalten)
  const groupedIngredients = useMemo(() => {
    const groups: Array<{ groupName: string | null; items: ScaledIngredient[] }> = [];
    for (const item of scaledIngredients) {
      const gName = item.ingredient.group_name || null;
      const existingGroup = groups.find((g) => g.groupName === gName);
      if (existingGroup) {
        existingGroup.items.push(item);
      } else {
        groups.push({ groupName: gName, items: [item] });
      }
    }
    return groups;
  }, [scaledIngredients]);

  if (loading && !recipe) {
    return (
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-10 text-[var(--ink-secondary)]">
        Rezept wird geladen…
      </div>
    );
  }

  if (!recipe) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-16 text-center space-y-4">
        <h1 className="font-editorial text-2xl font-semibold">Rezept nicht gefunden</h1>
        <p className="text-[var(--ink-secondary)]">
          Dieses Rezept existiert nicht mehr oder wurde entfernt.
        </p>
        <Link
          href="/"
          className="inline-flex items-center gap-2 min-h-[44px] px-5 rounded-2xl bg-[var(--brand-terracotta)] text-white font-semibold text-sm"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Zurück zum Kochbuch</span>
        </Link>
      </div>
    );
  }

  async function handleSaveNotes() {
    if (!recipe) return;
    setSavingNotes(true);
    try {
      await saveNotes(recipe.id, notesDraft);
      setEditingNotes(false);
      showToast("Notizen gespeichert");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Notizen konnten nicht gespeichert werden",
        "error"
      );
    } finally {
      setSavingNotes(false);
    }
  }

  async function handleConfirmDelete() {
    if (!recipe) return;
    setDeleting(true);
    try {
      await deleteRecipe(recipe.id);
      showToast("Rezept gelöscht");
      router.push("/");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Löschen fehlgeschlagen",
        "error"
      );
      setDeleting(false);
    }
  }

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-8 space-y-6 pb-28 lg:pb-12">
      {/* Top Breadcrumb & Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href="/"
          className="inline-flex items-center gap-2 min-h-[44px] px-3 -ml-3 rounded-xl text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" aria-hidden="true" />
          <span>Alle Rezepte</span>
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            aria-pressed={recipe.is_favorite}
            onClick={() => toggleFavorite(recipe.id)}
            className={cn(
              "min-h-[44px] px-3.5 rounded-xl border text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer",
              recipe.is_favorite
                ? "bg-[var(--brand-terracotta-soft)] border-[var(--brand-terracotta)]/40 text-[var(--brand-terracotta)]"
                : "bg-[var(--bg-surface)] border-[var(--border-warm)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            )}
          >
            <Heart
              className={cn("w-4 h-4", recipe.is_favorite && "fill-current")}
              aria-hidden="true"
            />
            <span>Favorit</span>
          </button>

          <button
            type="button"
            aria-pressed={recipe.is_kid_friendly}
            onClick={() => toggleKidFriendly(recipe.id)}
            className={cn(
              "min-h-[44px] px-3.5 rounded-xl border text-sm font-semibold flex items-center gap-1.5 transition-colors cursor-pointer",
              recipe.is_kid_friendly
                ? "bg-amber-50 border-amber-300 text-amber-900"
                : "bg-[var(--bg-surface)] border-[var(--border-warm)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)]"
            )}
          >
            <Baby className="w-4 h-4" aria-hidden="true" />
            <span>Kind-tauglich</span>
          </button>

          <Link
            href={`/recipes/${recipe.id}/edit`}
            className="min-h-[44px] px-3.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-surface)] hover:bg-[var(--bg-subtle)] text-sm font-semibold text-[var(--ink-primary)] flex items-center gap-1.5"
          >
            <Edit3 className="w-4 h-4" aria-hidden="true" />
            <span>Bearbeiten</span>
          </Link>

          <button
            type="button"
            onClick={() => setDeleteDialogOpen(true)}
            aria-label="Rezept löschen"
            className="min-w-[44px] min-h-[44px] px-3 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-surface)] hover:bg-red-50 hover:border-red-200 text-[var(--ink-secondary)] hover:text-[var(--danger-red)] flex items-center justify-center transition-colors cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      </div>

      {/* Hero Header Card */}
      <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] overflow-hidden shadow-xs">
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="lg:col-span-5 aspect-[16/10] lg:aspect-auto bg-[var(--bg-subtle)] relative min-h-[220px]">
            {recipe.image_url ? (
              <img
                src={recipe.image_url}
                alt={recipe.title}
                fetchPriority="high"
                width={960}
                height={720}
                className="w-full h-full object-cover"
              />
            ) : (
              <div className="w-full h-full flex flex-col items-center justify-center text-[var(--ink-secondary)] gap-2 py-12">
                <ChefHat className="w-12 h-12 opacity-40" aria-hidden="true" />
                <span className="text-sm">Kein Rezeptfoto</span>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--bg-subtle)] text-[var(--ink-primary)]">
                  {recipe.category}
                </span>
                {recipe.is_thermomix && (
                  <span className="px-3 py-1 rounded-full text-xs font-semibold bg-[var(--tm-sage-soft)] text-[var(--tm-sage)] border border-[#2E6F4E]/20">
                    Thermomix
                  </span>
                )}
                {recipe.total_time_min !== null && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--bg-subtle)] text-[var(--ink-secondary)] tabular-nums">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{recipe.total_time_min} Min. gesamt</span>
                  </span>
                )}
                {recipe.cooked_count > 0 && (
                  <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-xs font-semibold bg-[var(--brand-terracotta-soft)] text-[var(--brand-terracotta)] tabular-nums">
                    <Flame className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{recipe.cooked_count}× gekocht</span>
                  </span>
                )}
              </div>

              <h1 className="heading-hero font-semibold text-[var(--ink-primary)]">
                {recipe.title}
              </h1>

              {recipe.description && (
                <p className="text-[var(--ink-secondary)] text-base leading-relaxed">
                  {recipe.description}
                </p>
              )}

              {recipe.tags.length > 0 && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {recipe.tags.map((tag) => (
                    <span
                      key={tag}
                      className="px-2.5 py-1 rounded-lg bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-xs font-medium text-[var(--ink-secondary)]"
                    >
                      #{tag}
                    </span>
                  ))}
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-4 border-t border-[var(--border-warm)]">
              <div className="text-xs sm:text-sm text-[var(--ink-secondary)]">
                {recipe.source_url ? (
                  <a
                    href={recipe.source_url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 font-medium hover:text-[var(--brand-terracotta)] underline"
                  >
                    <span>
                      Originalquelle: {recipe.source_name || "Link öffnen"}
                    </span>
                    <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                  </a>
                ) : recipe.source_name ? (
                  <span>Quelle: {recipe.source_name}</span>
                ) : (
                  <span>Eigenes Familienrezept</span>
                )}
              </div>

              <div className="hidden lg:flex items-center gap-3">
                <button
                  type="button"
                  onClick={() => setShoppingOpen(true)}
                  className="min-h-[48px] px-5 rounded-2xl border-2 border-[var(--brand-terracotta)] text-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-soft)] font-semibold text-sm flex items-center gap-2 transition-colors cursor-pointer"
                >
                  <ShoppingCart className="w-4 h-4" aria-hidden="true" />
                  <span>Auf Einkaufsliste (FamilyOS)</span>
                </button>

                <Link
                  href={`/recipes/${recipe.id}/cook?servings=${targetServings}`}
                  className="min-h-[48px] px-6 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white font-semibold text-sm flex items-center gap-2 transition-colors shadow-xs"
                >
                  <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                  <span>Jetzt kochen</span>
                </Link>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Main 2-Column Content */}
      <div className="grid grid-cols-1 lg:grid-cols-[380px_1fr] gap-6 items-start">
        {/* Left Sticky Column: Scaler + Ingredients */}
        <aside className="lg:sticky lg:top-20 space-y-4">
          <div className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-6 shadow-xs space-y-5">
            {/* Personen-Skalierer */}
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-editorial text-xl font-semibold text-[var(--ink-primary)]">
                  Zutaten
                </h2>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    aria-label="Eine Portion weniger"
                    onClick={() =>
                      setServingsOverride(Math.max(1, targetServings - 1))
                    }
                    className="min-w-[36px] min-h-[36px] rounded-xl border border-[var(--border-warm)] bg-[var(--bg-canvas)] flex items-center justify-center hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Minus className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <span className="min-w-[5.5rem] text-center text-sm font-semibold tabular-nums">
                    {targetServings}{" "}
                    {targetServings === 1 ? "Person" : "Personen"}
                  </span>
                  <button
                    type="button"
                    aria-label="Eine Portion mehr"
                    onClick={() =>
                      setServingsOverride(Math.min(24, targetServings + 1))
                    }
                    className="min-w-[36px] min-h-[36px] rounded-xl border border-[var(--border-warm)] bg-[var(--bg-canvas)] flex items-center justify-center hover:bg-[var(--bg-subtle)] cursor-pointer"
                  >
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>

              <div
                role="group"
                aria-label="Personenanzahl schnell wählen"
                className="grid grid-cols-5 gap-1.5"
              >
                {QUICK_SERVINGS.map((count) => {
                  const isActive = targetServings === count;
                  const isBase = recipe.base_servings === count;
                  return (
                    <button
                      key={count}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => setServingsOverride(count)}
                      className={cn(
                        "relative min-h-[44px] rounded-xl font-semibold text-sm tabular-nums border transition-colors cursor-pointer flex flex-col items-center justify-center",
                        isActive
                          ? "bg-[var(--brand-terracotta)] border-[var(--brand-terracotta)] text-white shadow-xs"
                          : "bg-[var(--bg-canvas)] border-[var(--border-warm)] text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
                      )}
                    >
                      <span>{count}</span>
                      {isBase && (
                        <span
                          className={cn(
                            "text-[9px] leading-none font-medium",
                            isActive ? "text-white/90" : "text-[var(--ink-secondary)]"
                          )}
                        >
                          Basis
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Thermomix Mixtopf-Überlauf-Warnung */}
            {mixtopfWarning?.shouldWarn && mixtopfWarning.message && (
              <div
                role="status"
                className="rounded-2xl bg-[var(--warn-amber-bg)] border border-amber-300 p-3.5 text-xs sm:text-sm text-amber-950 flex items-start gap-2.5"
              >
                <AlertTriangle
                  className="w-5 h-5 shrink-0 text-[var(--warn-amber)] mt-0.5"
                  aria-hidden="true"
                />
                <p className="leading-snug font-medium">{mixtopfWarning.message}</p>
              </div>
            )}

            {/* Skalierte Zutatenliste */}
            <div className="space-y-4">
              {groupedIngredients.map((group) => (
                <div key={group.groupName ?? "__default"} className="space-y-2">
                  {group.groupName && (
                    <h3 className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)] pt-1">
                      {group.groupName}
                    </h3>
                  )}
                  <ul className="divide-y divide-[var(--border-warm)]/60">
                    {group.items.map((item) => {
                      const showTip = openRoundingTipId === item.ingredient.id;
                      return (
                        <li
                          key={item.ingredient.id}
                          className="py-2.5 flex items-start justify-between gap-3 text-sm sm:text-base"
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="font-medium text-[var(--ink-primary)]">
                                {item.ingredient.name}
                              </span>
                              {item.roundingNote && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    setOpenRoundingTipId(
                                      showTip ? null : item.ingredient.id
                                    )
                                  }
                                  aria-label={`Rundungshinweis: ${item.roundingNote}`}
                                  title={item.roundingNote}
                                  className="inline-flex items-center justify-center w-6 h-6 rounded-full bg-[var(--bg-subtle)] text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] cursor-pointer"
                                >
                                  <Info className="w-3.5 h-3.5" aria-hidden="true" />
                                </button>
                              )}
                            </div>
                            {item.ingredient.preparation_note && (
                              <p className="text-xs text-[var(--ink-secondary)]">
                                {item.ingredient.preparation_note}
                              </p>
                            )}
                            {showTip && item.roundingNote && (
                              <p className="text-xs text-[var(--tm-sage)] font-medium mt-0.5">
                                {item.roundingNote}
                              </p>
                            )}
                          </div>

                          <span className="shrink-0 font-semibold text-[var(--ink-primary)] tabular-nums text-right">
                            {item.displayAmount ? (
                              <>
                                {item.displayAmount}
                                {item.unit ? ` ${item.unit}` : ""}
                              </>
                            ) : (
                              <span className="text-xs font-normal text-[var(--ink-secondary)]">
                                nach Geschmack
                              </span>
                            )}
                          </span>
                        </li>
                      );
                    })}
                  </ul>
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShoppingOpen(true)}
              className="w-full min-h-[48px] px-4 rounded-2xl border-2 border-[var(--brand-terracotta)] text-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-soft)] font-semibold text-sm flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <ShoppingCart className="w-4 h-4" aria-hidden="true" />
              <span>Auf Einkaufsliste (FamilyOS)</span>
            </button>
          </div>
        </aside>

        {/* Right Column: Steps & Inline Notes */}
        <div className="space-y-6">
          {/* Unsere Notizen (Inline editierbar) */}
          <section className="rounded-3xl bg-[#FFFDF8] border border-amber-200/90 p-5 sm:p-6 shadow-xs space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <StickyNote className="w-5 h-5 text-amber-700" aria-hidden="true" />
                <h2 className="font-editorial text-lg font-semibold text-[var(--ink-primary)]">
                  Unsere Notizen
                </h2>
              </div>

              {!editingNotes && (
                <button
                  type="button"
                  onClick={() => {
                    setNotesDraft(recipe.notes ?? "");
                    setEditingNotes(true);
                  }}
                  className="min-h-[38px] px-3 rounded-xl border border-[var(--border-warm)] bg-white hover:bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] flex items-center gap-1.5 cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{recipe.notes ? "Ändern" : "Notiz hinzufügen"}</span>
                </button>
              )}
            </div>

            {editingNotes ? (
              <div className="space-y-3">
                <label htmlFor="inline-notes-textarea" className="visually-hidden">
                  Unsere Notizen bearbeiten
                </label>
                <textarea
                  id="inline-notes-textarea"
                  rows={3}
                  value={notesDraft}
                  onChange={(e) => setNotesDraft(e.target.value)}
                  placeholder="z. B. Nächstes Mal 5 Min. länger überbacken oder etwas weniger Knoblauch…"
                  className="w-full rounded-2xl border border-[var(--border-warm)] bg-white p-3 text-sm sm:text-base text-[var(--ink-primary)]"
                />
                <div className="flex items-center gap-2 justify-end">
                  <button
                    type="button"
                    onClick={() => setEditingNotes(false)}
                    className="min-h-[40px] px-4 rounded-xl border border-[var(--border-warm)] bg-white text-xs sm:text-sm font-semibold cursor-pointer"
                  >
                    Abbrechen
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveNotes}
                    disabled={savingNotes}
                    className="min-h-[40px] px-4 rounded-xl bg-[var(--brand-terracotta)] text-white text-xs sm:text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Check className="w-4 h-4" aria-hidden="true" />
                    <span>{savingNotes ? "Speichert…" : "Notiz speichern"}</span>
                  </button>
                </div>
              </div>
            ) : recipe.notes ? (
              <p className="text-sm sm:text-base text-[var(--ink-primary)] whitespace-pre-line leading-relaxed">
                {recipe.notes}
              </p>
            ) : (
              <p className="text-sm text-[var(--ink-secondary)] italic">
                Noch keine eigenen Notizen hinterlegt – perfekt für kleine Anpassungen nach
                dem Kochen.
              </p>
            )}
          </section>

          {/* Zubereitungsschritte */}
          <section className="space-y-4">
            <div className="flex items-center justify-between gap-3">
              <h2 className="font-editorial text-2xl font-semibold text-[var(--ink-primary)]">
                Zubereitung
              </h2>
              <Link
                href={`/recipes/${recipe.id}/cook?servings=${targetServings}`}
                className="inline-flex items-center gap-2 min-h-[44px] px-4 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white text-sm font-semibold transition-colors"
              >
                <Play className="w-4 h-4 fill-current" aria-hidden="true" />
                <span>Kochmodus starten</span>
              </Link>
            </div>

            <ol className="space-y-4">
              {recipe.steps.map((step) => {
                const stepIngredients = (step.ingredient_refs ?? [])
                  .map((ref) => {
                    const ing = recipe.ingredients.find(
                      (i) => i.id === ref.ingredient_id
                    );
                    if (!ing) return null;
                    return scaleIngredient(
                      ing,
                      recipe.base_servings,
                      targetServings,
                      ref.fraction
                    );
                  })
                  .filter((item): item is ScaledIngredient => item !== null);

                return (
                  <li
                    key={step.id}
                    className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-6 shadow-xs space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-3">
                        <span className="w-8 h-8 rounded-full bg-[var(--brand-terracotta-soft)] text-[var(--brand-terracotta)] font-bold text-sm flex items-center justify-center tabular-nums">
                          {step.step_number}
                        </span>
                        {step.title && (
                          <h3 className="font-semibold text-base sm:text-lg text-[var(--ink-primary)]">
                            {step.title}
                          </h3>
                        )}
                      </div>

                      {step.timer_seconds !== null &&
                        step.timer_seconds > 0 &&
                        !step.tm_settings?.time_sec && (
                          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-xl bg-[var(--bg-subtle)] text-[var(--ink-primary)] text-xs font-semibold tabular-nums">
                            <Timer className="w-3.5 h-3.5 text-[var(--brand-terracotta)]" aria-hidden="true" />
                            <span>Timer: {formatThermomixTime(step.timer_seconds)}</span>
                          </span>
                        )}
                    </div>

                    {stepIngredients.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {stepIngredients.map((si) => (
                          <span
                            key={`${step.id}-${si.ingredient.id}`}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] text-xs font-medium text-[var(--ink-primary)] tabular-nums"
                          >
                            {si.displayAmount && (
                              <strong>
                                {si.displayAmount}
                                {si.unit ? ` ${si.unit}` : ""}
                              </strong>
                            )}
                            <span>{si.ingredient.name}</span>
                          </span>
                        ))}
                      </div>
                    )}

                    <ThermomixBadgeBar settings={step.tm_settings} />

                    <p className="text-base text-[var(--ink-primary)] leading-relaxed">
                      {step.instruction}
                    </p>
                  </li>
                );
              })}
            </ol>
          </section>
        </div>
      </div>

      {/* Mobile Fixed Action Bar */}
      <div className="lg:hidden fixed bottom-16 inset-x-0 z-20 px-4 py-2.5 bg-[var(--bg-canvas)]/95 backdrop-blur-md border-t border-[var(--border-warm)] flex items-center gap-2.5">
        <button
          type="button"
          onClick={() => setShoppingOpen(true)}
          className="flex-1 min-h-[48px] px-3 rounded-2xl border-2 border-[var(--brand-terracotta)] bg-white text-[var(--brand-terracotta)] font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <ShoppingCart className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Einkaufsliste</span>
        </button>
        <Link
          href={`/recipes/${recipe.id}/cook?servings=${targetServings}`}
          className="flex-1 min-h-[48px] px-3 rounded-2xl bg-[var(--brand-terracotta)] text-white font-semibold text-xs sm:text-sm flex items-center justify-center gap-1.5 shadow-sm"
        >
          <Play className="w-4 h-4 fill-current shrink-0" aria-hidden="true" />
          <span>Jetzt kochen</span>
        </Link>
      </div>

      {/* Shopping List Transfer Modal */}
      <ShoppingListModal
        open={shoppingOpen}
        onClose={() => setShoppingOpen(false)}
        recipeTitle={recipe.title}
        targetServings={targetServings}
        scaledIngredients={scaledIngredients}
      />

      {/* Destructive Delete Confirmation Dialog (Modern Web Guidance: safe action autofocused) */}
      <ModalDialog
        open={deleteDialogOpen}
        onClose={() => setDeleteDialogOpen(false)}
        titleId="delete-recipe-title"
        title="Rezept wirklich löschen?"
        closeOnBackdrop={false}
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={deleting}
              className="min-h-[44px] px-4 rounded-xl bg-[var(--danger-red)] text-white text-sm font-semibold cursor-pointer"
            >
              {deleting ? "Löscht…" : "Endgültig löschen"}
            </button>
            <button
              type="button"
              autoFocus
              onClick={() => setDeleteDialogOpen(false)}
              className="min-h-[44px] px-4 rounded-xl border border-[var(--border-warm)] bg-white text-sm font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              Abbrechen
            </button>
          </div>
        }
      >
        <p className="text-sm sm:text-base text-[var(--ink-secondary)]">
          Möchtest du <strong>„{recipe.title}“</strong> dauerhaft aus eurem Familien-Kochbuch
          entfernen? Diese Aktion kann nicht rückgängig gemacht werden.
        </p>
      </ModalDialog>
    </div>
  );
}
