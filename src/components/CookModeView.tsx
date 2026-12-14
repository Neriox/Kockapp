"use client";

import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  X,
  Check,
  ChevronLeft,
  ChevronRight,
  Timer,
  Play,
  Pause,
  ListOrdered,
  ShoppingBag,
  Sun,
  Moon,
  PartyPopper,
  Flame,
  BellRing,
} from "lucide-react";
import { useCookbook } from "@/components/CookbookProvider";
import { useToast } from "@/components/ToastProvider";
import { ThermomixBadgeBar } from "@/components/ThermomixBadgeBar";
import { ModalDialog } from "@/components/ModalDialog";
import { useWakeLock } from "@/hooks/useWakeLock";
import { playTimerChime } from "@/lib/timer-sound";
import {
  formatTimerClock,
  scaleIngredient,
  scaleIngredientsList,
  type ScaledIngredient,
} from "@/lib/scaling";
import { cn } from "@/lib/cn";

interface CookTimer {
  id: string;
  label: string;
  totalSeconds: number;
  endTimeMs: number | null;
  pausedRemainingSec: number | null;
  status: "running" | "paused" | "finished";
}

interface PersistedCookState {
  currentIndex: number;
  completedStepIds: string[];
  timers: CookTimer[];
  finishedScreen: boolean;
}

export function CookModeView({
  recipeId,
  initialServings,
}: {
  recipeId: string;
  initialServings?: number;
}) {
  const router = useRouter();
  const { getRecipe, loading, markAsCooked } = useCookbook();
  const { showToast } = useToast();
  const recipe = getRecipe(recipeId);

  const targetServings = initialServings ?? recipe?.base_servings ?? 4;
  const storageKey = `kockapp.cook.v1.${recipeId}`;

  const wakeLock = useWakeLock(true);

  const [currentIndex, setCurrentIndex] = useState(0);
  const [completedStepIds, setCompletedStepIds] = useState<string[]>([]);
  const [timers, setTimers] = useState<CookTimer[]>([]);
  const [finishedScreen, setFinishedScreen] = useState(false);
  const [hydrated, setHydrated] = useState(false);

  const [stepsDrawerOpen, setStepsDrawerOpen] = useState(false);
  const [ingredientsDrawerOpen, setIngredientsDrawerOpen] = useState(false);

  const [quickNote, setQuickNote] = useState("");
  const [markingCooked, setMarkingCooked] = useState(false);
  const [markedDone, setMarkedDone] = useState(false);

  const [nowMs, setNowMs] = useState(() => Date.now());
  const chimedIdsRef = useRef<Set<string>>(new Set());
  const touchStartXRef = useRef<number | null>(null);

  // Restore saved progress from localStorage
  useEffect(() => {
    let active = true;
    void Promise.resolve().then(() => {
      if (!active) return;
      try {
        const raw = localStorage.getItem(storageKey);
        if (raw) {
          const parsed = JSON.parse(raw) as Partial<PersistedCookState>;
          if (typeof parsed.currentIndex === "number") {
            setCurrentIndex(Math.max(0, parsed.currentIndex));
          }
          if (Array.isArray(parsed.completedStepIds)) {
            setCompletedStepIds(parsed.completedStepIds);
          }
          if (Array.isArray(parsed.timers)) {
            setTimers(parsed.timers);
          }
          if (typeof parsed.finishedScreen === "boolean") {
            setFinishedScreen(parsed.finishedScreen);
          }
        }
      } catch {
        // ignore storage errors
      } finally {
        if (active) setHydrated(true);
      }
    });
    return () => {
      active = false;
    };
  }, [storageKey]);

  // Persist progress to localStorage
  useEffect(() => {
    if (!hydrated) return;
    try {
      const state: PersistedCookState = {
        currentIndex,
        completedStepIds,
        timers,
        finishedScreen,
      };
      localStorage.setItem(storageKey, JSON.stringify(state));
    } catch {
      // ignore
    }
  }, [hydrated, currentIndex, completedStepIds, timers, finishedScreen, storageKey]);

  // Tick active timers every 500ms
  useEffect(() => {
    if (!timers.some((t) => t.status === "running")) return;
    const interval = setInterval(() => {
      const currentNow = Date.now();
      setNowMs(currentNow);
      setTimers((prev) =>
        prev.map((timer) => {
          if (
            timer.status === "running" &&
            timer.endTimeMs !== null &&
            currentNow >= timer.endTimeMs
          ) {
            if (!chimedIdsRef.current.has(timer.id)) {
              chimedIdsRef.current.add(timer.id);
              playTimerChime();
            }
            return {
              ...timer,
              status: "finished",
              endTimeMs: null,
              pausedRemainingSec: 0,
            };
          }
          return timer;
        })
      );
    }, 500);

    return () => clearInterval(interval);
  }, [timers]);

  const allScaledIngredients = useMemo(() => {
    if (!recipe) return [];
    return scaleIngredientsList(
      recipe.ingredients,
      recipe.base_servings,
      targetServings
    );
  }, [recipe, targetServings]);

  const steps = useMemo(() => recipe?.steps ?? [], [recipe]);
  const safeIndex = Math.min(currentIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex];

  // Keyboard navigation
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLInputElement
      ) {
        return;
      }
      if (e.key === "ArrowRight" && !finishedScreen) {
        if (safeIndex < steps.length - 1) {
          setCurrentIndex(safeIndex + 1);
        } else {
          setFinishedScreen(true);
        }
      } else if (e.key === "ArrowLeft") {
        if (finishedScreen) {
          setFinishedScreen(false);
        } else if (safeIndex > 0) {
          setCurrentIndex(safeIndex - 1);
        }
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [finishedScreen, safeIndex, steps.length]);

  const startTimer = useCallback(
    (seconds: number, label: string) => {
      const now = Date.now();
      const id = `timer-${now}-${Math.random().toString(36).slice(2, 6)}`;
      setNowMs(now);
      setTimers((prev) => [
        ...prev,
        {
          id,
          label,
          totalSeconds: seconds,
          endTimeMs: now + seconds * 1000,
          pausedRemainingSec: null,
          status: "running",
        },
      ]);
      showToast(`Timer gestartet: ${label} (${formatTimerClock(seconds)})`, "info");
    },
    [showToast]
  );

  const togglePauseTimer = useCallback((timerId: string) => {
    setTimers((prev) => {
      const now = Date.now();
      return prev.map((t) => {
        if (t.id !== timerId) return t;
        if (t.status === "running" && t.endTimeMs !== null) {
          const rem = Math.max(0, Math.ceil((t.endTimeMs - now) / 1000));
          return {
            ...t,
            status: "paused",
            endTimeMs: null,
            pausedRemainingSec: rem,
          };
        }
        if (t.status === "paused" && t.pausedRemainingSec !== null) {
          return {
            ...t,
            status: "running",
            endTimeMs: now + t.pausedRemainingSec * 1000,
            pausedRemainingSec: null,
          };
        }
        return t;
      });
    });
  }, []);

  const addMinuteToTimer = useCallback((timerId: string) => {
    setTimers((prev) => {
      const now = Date.now();
      return prev.map((t) => {
        if (t.id !== timerId) return t;
        if (t.status === "running" && t.endTimeMs !== null) {
          return { ...t, endTimeMs: t.endTimeMs + 60_000 };
        }
        if (t.status === "paused" && t.pausedRemainingSec !== null) {
          return { ...t, pausedRemainingSec: t.pausedRemainingSec + 60 };
        }
        if (t.status === "finished") {
          chimedIdsRef.current.delete(t.id);
          return {
            ...t,
            status: "running",
            endTimeMs: now + 60_000,
            pausedRemainingSec: null,
          };
        }
        return t;
      });
    });
  }, []);

  const removeTimer = useCallback((timerId: string) => {
    setTimers((prev) => prev.filter((t) => t.id !== timerId));
  }, []);

  if (loading && !recipe) {
    return (
      <div className="min-h-[100dvh] flex items-center justify-center bg-[var(--bg-canvas)] text-[var(--ink-secondary)]">
        Kochmodus wird vorbereitet…
      </div>
    );
  }

  if (!recipe || steps.length === 0) {
    return (
      <div className="min-h-[100dvh] flex flex-col items-center justify-center p-6 text-center bg-[var(--bg-canvas)] space-y-4">
        <h1 className="font-editorial text-2xl font-semibold">
          Keine Zubereitungsschritte vorhanden
        </h1>
        <Link
          href={recipe ? `/recipes/${recipe.id}` : "/"}
          className="min-h-[48px] px-6 rounded-2xl bg-[var(--brand-terracotta)] text-white font-semibold flex items-center"
        >
          Zurück zum Rezept
        </Link>
      </div>
    );
  }

  const currentStepIngredients: ScaledIngredient[] = currentStep
    ? (currentStep.ingredient_refs ?? [])
        .map((ref) => {
          const ing = recipe.ingredients.find((i) => i.id === ref.ingredient_id);
          if (!ing) return null;
          return scaleIngredient(
            ing,
            recipe.base_servings,
            targetServings,
            ref.fraction
          );
        })
        .filter((x): x is ScaledIngredient => x !== null)
    : [];

  const stepTimerSeconds =
    currentStep?.timer_seconds ?? currentStep?.tm_settings?.time_sec ?? null;

  function handleDoneAndNext() {
    if (currentStep && !completedStepIds.includes(currentStep.id)) {
      setCompletedStepIds((prev) => [...prev, currentStep.id]);
    }
    if (safeIndex < steps.length - 1) {
      setCurrentIndex(safeIndex + 1);
    } else {
      setFinishedScreen(true);
    }
  }

  function handlePrev() {
    if (finishedScreen) {
      setFinishedScreen(false);
    } else if (safeIndex > 0) {
      setCurrentIndex(safeIndex - 1);
    }
  }

  async function handleFinishRecipe() {
    if (!recipe) return;
    setMarkingCooked(true);
    try {
      await markAsCooked(recipe.id, quickNote);
      setMarkedDone(true);
      try {
        localStorage.removeItem(storageKey);
      } catch {
        // ignore
      }
      showToast("Als gekocht markiert! Guten Appetit!", "success");
      router.push(`/recipes/${recipe.id}`);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Speichern fehlgeschlagen",
        "error"
      );
      setMarkingCooked(false);
    }
  }

  const progressPct = finishedScreen
    ? 100
    : Math.round(((safeIndex + 1) / steps.length) * 100);

  return (
    <div className="min-h-[100dvh] flex flex-col bg-[var(--bg-canvas)] text-[var(--ink-primary)]">
      {/* Top Control Header */}
      <header className="sticky top-0 z-30 bg-[var(--bg-surface)]/95 backdrop-blur-md border-b border-[var(--border-warm)] pt-safe">
        <div className="max-w-4xl mx-auto px-4 h-16 flex items-center justify-between gap-2">
          <Link
            href={`/recipes/${recipe.id}`}
            aria-label="Kochmodus verlassen"
            className="min-w-[44px] min-h-[44px] -ml-2 px-2.5 rounded-xl flex items-center gap-1.5 text-sm font-semibold text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
          >
            <X className="w-5 h-5" aria-hidden="true" />
            <span className="hidden sm:inline">Beenden</span>
          </Link>

          <div className="flex-1 min-w-0 px-2 text-center">
            <div className="text-xs font-semibold text-[var(--ink-secondary)] truncate">
              {recipe.title} · {targetServings} Pers.
            </div>
            <div className="text-xs font-bold text-[var(--ink-primary)] tabular-nums">
              {finishedScreen
                ? "Geschafft!"
                : `Schritt ${safeIndex + 1} von ${steps.length}`}
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={wakeLock.toggle}
              aria-pressed={wakeLock.enabled}
              title={
                wakeLock.supported
                  ? wakeLock.enabled
                    ? "Display bleibt an (aktiv)"
                    : "Display-Sperre normal"
                  : "Display-Wachhalter"
              }
              className={cn(
                "min-h-[40px] px-2.5 rounded-xl border text-xs font-semibold flex items-center gap-1.5 cursor-pointer",
                wakeLock.enabled
                  ? "bg-[var(--tm-sage-soft)] border-[#2E6F4E]/25 text-[var(--tm-sage)]"
                  : "bg-[var(--bg-canvas)] border-[var(--border-warm)] text-[var(--ink-secondary)]"
              )}
            >
              {wakeLock.enabled ? (
                <Sun className="w-4 h-4 shrink-0" aria-hidden="true" />
              ) : (
                <Moon className="w-4 h-4 shrink-0" aria-hidden="true" />
              )}
              <span className="hidden sm:inline">
                {wakeLock.enabled ? "Display bleibt an" : "Display aus"}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setIngredientsDrawerOpen(true)}
              aria-label="Alle Zutaten anzeigen"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ShoppingBag className="w-4 h-4 text-[var(--brand-terracotta)]" aria-hidden="true" />
              <span className="hidden sm:inline">Zutaten</span>
            </button>

            <button
              type="button"
              onClick={() => setStepsDrawerOpen(true)}
              aria-label="Schrittübersicht öffnen"
              className="min-w-[44px] min-h-[44px] px-2.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-xs font-semibold flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ListOrdered className="w-4 h-4" aria-hidden="true" />
              <span className="hidden sm:inline">Schritte</span>
            </button>
          </div>
        </div>

        {/* Fortschrittsbalken */}
        <div className="w-full h-1.5 bg-[var(--bg-subtle)]">
          <div
            className="h-full bg-[var(--brand-terracotta)] transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>
      </header>

      {/* Pinned Parallel Timers Strip */}
      {timers.length > 0 && (
        <div className="bg-[#231C16] text-white px-4 py-2.5 border-b border-[#3B3026]">
          <div className="max-w-4xl mx-auto flex flex-wrap items-center gap-2.5">
            {timers.map((timer) => {
              const remainingSec =
                timer.status === "running" && timer.endTimeMs !== null
                  ? Math.max(0, Math.ceil((timer.endTimeMs - nowMs) / 1000))
                  : timer.pausedRemainingSec ?? 0;

              return (
                <div
                  key={timer.id}
                  className={cn(
                    "flex items-center gap-2 px-3 py-1.5 rounded-2xl border text-sm font-semibold tabular-nums",
                    timer.status === "finished"
                      ? "bg-[var(--brand-terracotta)] border-white/40 animate-pulse"
                      : "bg-[#352B22] border-[#4B3E33]"
                  )}
                >
                  {timer.status === "finished" ? (
                    <BellRing className="w-4 h-4 shrink-0" aria-hidden="true" />
                  ) : (
                    <Timer className="w-4 h-4 shrink-0 text-amber-300" aria-hidden="true" />
                  )}
                  <span className="max-w-[130px] truncate text-xs text-white/85">
                    {timer.label}
                  </span>
                  <span className="text-base font-bold">
                    {timer.status === "finished"
                      ? "Fertig!"
                      : formatTimerClock(remainingSec)}
                  </span>

                  {timer.status !== "finished" && (
                    <button
                      type="button"
                      onClick={() => togglePauseTimer(timer.id)}
                      aria-label={
                        timer.status === "running" ? "Timer pausieren" : "Timer fortsetzen"
                      }
                      className="p-1.5 rounded-lg hover:bg-white/15 cursor-pointer"
                    >
                      {timer.status === "running" ? (
                        <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                      ) : (
                        <Play className="w-3.5 h-3.5" aria-hidden="true" />
                      )}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => addMinuteToTimer(timer.id)}
                    aria-label="1 Minute hinzufügen"
                    className="px-1.5 py-0.5 rounded-lg bg-white/15 hover:bg-white/25 text-xs cursor-pointer"
                  >
                    +1m
                  </button>

                  <button
                    type="button"
                    onClick={() => removeTimer(timer.id)}
                    aria-label="Timer entfernen"
                    className="p-1 rounded-lg hover:bg-white/15 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Main Step Card / Completion Screen */}
      <main
        className="flex-1 max-w-3xl w-full mx-auto px-4 sm:px-6 py-6 sm:py-10 flex flex-col justify-center"
        style={{ touchAction: "pan-y" }}
        onTouchStart={(e) => {
          touchStartXRef.current = e.touches[0]?.clientX ?? null;
        }}
        onTouchEnd={(e) => {
          const startX = touchStartXRef.current;
          const endX = e.changedTouches[0]?.clientX ?? null;
          touchStartXRef.current = null;
          if (startX === null || endX === null) return;
          const diff = endX - startX;
          if (Math.abs(diff) < 60) return;
          if (diff < 0 && !finishedScreen) {
            handleDoneAndNext();
          } else if (diff > 0) {
            handlePrev();
          }
        }}
      >
        {finishedScreen ? (
          <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-10 shadow-sm text-center space-y-6">
            <div className="w-16 h-16 mx-auto rounded-3xl bg-[var(--brand-terracotta-soft)] text-[var(--brand-terracotta)] flex items-center justify-center">
              <PartyPopper className="w-8 h-8" aria-hidden="true" />
            </div>

            <div className="space-y-2">
              <h1 className="heading-hero font-semibold text-[var(--ink-primary)]">
                Guten Appetit!
              </h1>
              <p className="text-[var(--ink-secondary)] text-base">
                Ihr habt alle {steps.length} Schritte für{" "}
                <strong>{recipe.title}</strong> abgeschlossen.
              </p>
            </div>

            <div className="text-left space-y-2 max-w-lg mx-auto">
              <label
                htmlFor="cook-quick-note"
                className="block text-sm font-semibold text-[var(--ink-primary)]"
              >
                Kurze Notiz fürs nächste Mal (optional)
              </label>
              <textarea
                id="cook-quick-note"
                rows={3}
                value={quickNote}
                onChange={(e) => setQuickNote(e.target.value)}
                placeholder="Hat etwas gefehlt? Kurz für nächstes Mal notieren…"
                className="w-full rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/70 p-3.5 text-base"
              />
            </div>

            <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={handleFinishRecipe}
                disabled={markingCooked || markedDone}
                className="w-full sm:w-auto min-h-[54px] px-7 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white font-semibold text-base flex items-center justify-center gap-2 transition-colors shadow-sm cursor-pointer"
              >
                <Flame className="w-5 h-5" aria-hidden="true" />
                <span>
                  {markingCooked ? "Speichert…" : "Als gekocht markieren"}
                </span>
              </button>

              <Link
                href={`/recipes/${recipe.id}`}
                className="w-full sm:w-auto min-h-[54px] px-6 rounded-2xl border border-[var(--border-warm)] bg-white hover:bg-[var(--bg-subtle)] text-[var(--ink-primary)] font-semibold text-base flex items-center justify-center"
              >
                Zurück zum Rezept
              </Link>
            </div>
          </section>
        ) : (
          <article className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-9 shadow-sm space-y-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="w-11 h-11 rounded-2xl bg-[var(--brand-terracotta)] text-white font-bold text-lg flex items-center justify-center tabular-nums">
                  {currentStep.step_number}
                </span>
                <div>
                  <span className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                    Schritt {safeIndex + 1} von {steps.length}
                  </span>
                  {currentStep.title && (
                    <h1 className="font-editorial text-xl sm:text-2xl font-semibold text-[var(--ink-primary)]">
                      {currentStep.title}
                    </h1>
                  )}
                </div>
              </div>

              {completedStepIds.includes(currentStep.id) && (
                <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--tm-sage-soft)] text-[var(--tm-sage)] text-xs font-semibold">
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Abgehakt</span>
                </span>
              )}
            </div>

            {/* Schrittbezogene skalierte Zutaten direkt im Schritt */}
            {currentStepIngredients.length > 0 && (
              <div className="rounded-2xl bg-[var(--bg-canvas)] border border-[var(--border-warm)] p-4 space-y-2">
                <div className="text-xs font-bold uppercase tracking-wider text-[var(--ink-secondary)]">
                  Zutaten für diesen Schritt ({targetServings} Pers.)
                </div>
                <div className="flex flex-wrap gap-2">
                  {currentStepIngredients.map((si) => (
                    <span
                      key={si.ingredient.id}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-[var(--border-warm)] text-sm sm:text-base font-medium text-[var(--ink-primary)] shadow-2xs tabular-nums"
                    >
                      {si.displayAmount && (
                        <strong className="text-[var(--brand-terracotta)]">
                          {si.displayAmount}
                          {si.unit ? ` ${si.unit}` : ""}
                        </strong>
                      )}
                      <span>{si.ingredient.name}</span>
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Thermomix-Parameter Leiste */}
            <ThermomixBadgeBar settings={currentStep.tm_settings} large />

            {/* Schrittanleitung in gut lesbarer Küche-Schrift */}
            <p className="heading-cook-step font-medium text-[var(--ink-primary)]">
              {currentStep.instruction}
            </p>

            {/* Klickbarer Live-Timer */}
            {stepTimerSeconds !== null && stepTimerSeconds > 0 && (
              <div className="pt-2">
                <button
                  type="button"
                  onClick={() =>
                    startTimer(
                      stepTimerSeconds,
                      currentStep.title || `Schritt ${currentStep.step_number}`
                    )
                  }
                  className="w-full sm:w-auto min-h-[54px] px-6 rounded-2xl bg-[var(--tm-sage)] hover:bg-[#23583D] text-white font-semibold text-base flex items-center justify-center gap-2.5 shadow-xs transition-colors cursor-pointer tabular-nums"
                >
                  <Timer className="w-5 h-5" aria-hidden="true" />
                  <span>Timer starten ({formatTimerClock(stepTimerSeconds)})</span>
                </button>
              </div>
            )}
          </article>
        )}
      </main>

      {/* Fixed Bottom Navigation Footer */}
      {!finishedScreen && (
        <footer className="sticky bottom-0 z-20 bg-[var(--bg-surface)]/95 backdrop-blur-md border-t border-[var(--border-warm)] pb-safe">
          <div className="max-w-3xl mx-auto px-4 py-3 flex items-center gap-3">
            <button
              type="button"
              onClick={handlePrev}
              disabled={safeIndex === 0}
              className="min-h-[56px] px-5 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] disabled:opacity-40 font-semibold text-base flex items-center justify-center gap-2 cursor-pointer"
            >
              <ChevronLeft className="w-5 h-5" aria-hidden="true" />
              <span>Zurück</span>
            </button>

            <button
              type="button"
              onClick={handleDoneAndNext}
              className="flex-1 min-h-[56px] px-6 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white font-semibold text-base sm:text-lg flex items-center justify-center gap-2 shadow-sm transition-colors cursor-pointer"
            >
              <Check className="w-5 h-5" aria-hidden="true" />
              <span>
                {safeIndex < steps.length - 1
                  ? "Erledigt & Weiter"
                  : "Kochen abschließen"}
              </span>
              {safeIndex < steps.length - 1 && (
                <ChevronRight className="w-5 h-5" aria-hidden="true" />
              )}
            </button>
          </div>
        </footer>
      )}

      {/* Alle Schritte Drawer */}
      <ModalDialog
        open={stepsDrawerOpen}
        onClose={() => setStepsDrawerOpen(false)}
        titleId="cook-steps-drawer-title"
        title="Alle Schritte"
        subtitle="Tippe auf einen Schritt, um direkt dorthin zu springen"
        variant="sheet"
      >
        <ol className="space-y-2">
          {steps.map((step, idx) => {
            const isCurrent = !finishedScreen && idx === safeIndex;
            const isDone = completedStepIds.includes(step.id);
            return (
              <li key={step.id}>
                <button
                  type="button"
                  onClick={() => {
                    setFinishedScreen(false);
                    setCurrentIndex(idx);
                    setStepsDrawerOpen(false);
                  }}
                  className={cn(
                    "w-full text-left p-3.5 rounded-2xl border flex items-start gap-3 transition-colors cursor-pointer",
                    isCurrent
                      ? "bg-[var(--brand-terracotta-soft)] border-[var(--brand-terracotta)]"
                      : "bg-[var(--bg-canvas)]/70 border-[var(--border-warm)] hover:bg-white"
                  )}
                >
                  <span
                    className={cn(
                      "w-7 h-7 rounded-full text-xs font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums",
                      isDone
                        ? "bg-[var(--tm-sage)] text-white"
                        : isCurrent
                          ? "bg-[var(--brand-terracotta)] text-white"
                          : "bg-[var(--bg-subtle)] text-[var(--ink-primary)]"
                    )}
                  >
                    {isDone ? <Check className="w-4 h-4" aria-hidden="true" /> : step.step_number}
                  </span>
                  <div className="min-w-0 flex-1">
                    {step.title && (
                      <div className="font-semibold text-sm text-[var(--ink-primary)]">
                        {step.title}
                      </div>
                    )}
                    <p className="text-xs sm:text-sm text-[var(--ink-secondary)] line-clamp-2">
                      {step.instruction}
                    </p>
                  </div>
                </button>
              </li>
            );
          })}
        </ol>
      </ModalDialog>

      {/* Alle Zutaten Drawer */}
      <ModalDialog
        open={ingredientsDrawerOpen}
        onClose={() => setIngredientsDrawerOpen(false)}
        titleId="cook-ingredients-drawer-title"
        title={`Alle Zutaten (${targetServings} Personen)`}
        variant="sheet"
      >
        <ul className="divide-y divide-[var(--border-warm)]">
          {allScaledIngredients.map((si) => (
            <li
              key={si.ingredient.id}
              className="py-3 flex items-baseline justify-between gap-4 text-base"
            >
              <span className="font-medium text-[var(--ink-primary)]">
                {si.ingredient.name}
                {si.ingredient.preparation_note && (
                  <span className="block text-xs text-[var(--ink-secondary)]">
                    {si.ingredient.preparation_note}
                  </span>
                )}
              </span>
              <span className="font-semibold text-[var(--brand-terracotta)] shrink-0 tabular-nums">
                {si.displayAmount
                  ? `${si.displayAmount}${si.unit ? ` ${si.unit}` : ""}`
                  : "nach Geschmack"}
              </span>
            </li>
          ))}
        </ul>
      </ModalDialog>
    </div>
  );
}
