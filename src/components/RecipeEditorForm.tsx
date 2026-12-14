"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import {
  Plus,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Upload,
  X,
  ChevronDown,
  ChevronUp,
  Sparkles,
} from "lucide-react";
import { useCookbook } from "@/components/CookbookProvider";
import { useToast } from "@/components/ToastProvider";
import { ThermomixBadgeBar } from "@/components/ThermomixBadgeBar";
import { normalizeGermanIngredientName } from "@/lib/familyos-sync";
import {
  RECIPE_CATEGORIES,
  SCALING_TYPE_LABELS,
  STANDARD_UNITS,
  type IngredientInput,
  type RecipeFormInput,
  type ScalingType,
  type StepInput,
} from "@/types/cookbook";
import { cn } from "@/lib/cn";

interface RecipeEditorFormProps {
  mode: "create" | "edit";
  recipeId?: string;
  initialData?: RecipeFormInput;
  submitLabel?: string;
  onCancel?: () => void;
}

function makeTempId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

function createEmptyIngredient(sortOrder: number): IngredientInput {
  return {
    id: makeTempId("ing"),
    sort_order: sortOrder,
    group_name: null,
    name: "",
    normalized_name: "",
    amount: null,
    unit: "g",
    scaling_type: "linear",
    min_amount: null,
    preparation_note: null,
  };
}

function createEmptyStep(stepNumber: number): StepInput {
  return {
    id: makeTempId("step"),
    step_number: stepNumber,
    title: null,
    instruction: "",
    tm_settings: null,
    timer_seconds: null,
    ingredient_refs: [],
  };
}

const DEFAULT_FORM: RecipeFormInput = {
  title: "",
  description: null,
  image_url: null,
  source_url: null,
  source_name: null,
  base_servings: 4,
  prep_time_min: null,
  total_time_min: null,
  is_thermomix: true,
  category: "Hauptgericht",
  tags: [],
  notes: null,
  is_favorite: false,
  is_kid_friendly: false,
  ingredients: [createEmptyIngredient(1)],
  steps: [createEmptyStep(1)],
};

export function RecipeEditorForm({
  mode,
  recipeId,
  initialData,
  submitLabel,
  onCancel,
}: RecipeEditorFormProps) {
  const router = useRouter();
  const { createRecipe, updateRecipe } = useCookbook();
  const { showToast } = useToast();

  const [form, setForm] = useState<RecipeFormInput>(() => {
    if (!initialData) return DEFAULT_FORM;
    return {
      ...initialData,
      ingredients:
        initialData.ingredients.length > 0
          ? initialData.ingredients.map((ing, i) => ({
              ...ing,
              id: ing.id || makeTempId(`ing-${i}`),
            }))
          : [createEmptyIngredient(1)],
      steps:
        initialData.steps.length > 0
          ? initialData.steps.map((s, i) => ({
              ...s,
              id: s.id || makeTempId(`step-${i}`),
            }))
          : [createEmptyStep(1)],
    };
  });

  const [tagInput, setTagInput] = useState("");
  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [expandedStepLinks, setExpandedStepLinks] = useState<Record<string, boolean>>({});

  async function handleImageUpload(file: File) {
    setUploadingImage(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/upload", { method: "POST", body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Upload fehlgeschlagen");
      setForm((prev) => ({ ...prev, image_url: data.url }));
      showToast("Foto hochgeladen");
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : "Foto konnte nicht hochgeladen werden",
        "error"
      );
    } finally {
      setUploadingImage(false);
    }
  }

  function addTag(raw: string) {
    const clean = raw.trim().replace(/^#/, "");
    if (!clean) return;
    if (!form.tags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setForm((prev) => ({ ...prev, tags: [...prev.tags, clean] }));
    }
    setTagInput("");
  }

  function updateIngredient(idx: number, patch: Partial<IngredientInput>) {
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients.map((ing, i) => {
        if (i !== idx) return ing;
        const next = { ...ing, ...patch };
        if (patch.name !== undefined) {
          next.normalized_name =
            normalizeGermanIngredientName(patch.name) || patch.name.toLowerCase();
        }
        return next;
      }),
    }));
  }

  function moveIngredient(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= form.ingredients.length) return;
    setForm((prev) => {
      const copy = [...prev.ingredients];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return {
        ...prev,
        ingredients: copy.map((item, i) => ({ ...item, sort_order: i + 1 })),
      };
    });
  }

  function removeIngredient(idx: number) {
    const removedId = form.ingredients[idx]?.id;
    setForm((prev) => ({
      ...prev,
      ingredients: prev.ingredients
        .filter((_, i) => i !== idx)
        .map((item, i) => ({ ...item, sort_order: i + 1 })),
      steps: prev.steps.map((step) => ({
        ...step,
        ingredient_refs: step.ingredient_refs.filter(
          (ref) => ref.ingredient_id !== removedId
        ),
      })),
    }));
  }

  function updateStep(idx: number, patch: Partial<StepInput>) {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps.map((s, i) => (i === idx ? { ...s, ...patch } : s)),
    }));
  }

  function moveStep(idx: number, dir: -1 | 1) {
    const target = idx + dir;
    if (target < 0 || target >= form.steps.length) return;
    setForm((prev) => {
      const copy = [...prev.steps];
      [copy[idx], copy[target]] = [copy[target], copy[idx]];
      return {
        ...prev,
        steps: copy.map((s, i) => ({ ...s, step_number: i + 1 })),
      };
    });
  }

  function removeStep(idx: number) {
    setForm((prev) => ({
      ...prev,
      steps: prev.steps
        .filter((_, i) => i !== idx)
        .map((s, i) => ({ ...s, step_number: i + 1 })),
    }));
  }

  function toggleStepIngredientRef(stepIdx: number, ingredientId: string) {
    const step = form.steps[stepIdx];
    if (!step) return;
    const exists = step.ingredient_refs.some(
      (r) => r.ingredient_id === ingredientId
    );
    const nextRefs = exists
      ? step.ingredient_refs.filter((r) => r.ingredient_id !== ingredientId)
      : [...step.ingredient_refs, { ingredient_id: ingredientId, fraction: 1 }];
    updateStep(stepIdx, { ingredient_refs: nextRefs });
  }

  function updateStepIngredientFraction(
    stepIdx: number,
    ingredientId: string,
    fraction: number
  ) {
    const step = form.steps[stepIdx];
    if (!step) return;
    const nextRefs = step.ingredient_refs.map((r) =>
      r.ingredient_id === ingredientId ? { ...r, fraction } : r
    );
    updateStep(stepIdx, { ingredient_refs: nextRefs });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);

    if (!form.title.trim()) {
      setErrorMsg("Bitte gib dem Rezept einen Titel.");
      return;
    }

    const cleanIngredients = form.ingredients
      .filter((i) => i.name.trim().length > 0)
      .map((ing, idx) => ({
        ...ing,
        sort_order: idx + 1,
        name: ing.name.trim(),
        normalized_name:
          normalizeGermanIngredientName(ing.name) || ing.name.trim().toLowerCase(),
        amount: ing.scaling_type === "to_taste" ? null : ing.amount,
      }));

    const cleanSteps = form.steps
      .filter((s) => s.instruction.trim().length > 0)
      .map((s, idx) => ({
        ...s,
        step_number: idx + 1,
        instruction: s.instruction.trim(),
      }));

    if (cleanIngredients.length === 0) {
      setErrorMsg("Bitte füge mindestens eine Zutat hinzu.");
      return;
    }
    if (cleanSteps.length === 0) {
      setErrorMsg("Bitte füge mindestens einen Zubereitungsschritt hinzu.");
      return;
    }

    const payload: RecipeFormInput = {
      ...form,
      title: form.title.trim(),
      ingredients: cleanIngredients,
      steps: cleanSteps,
    };

    setSaving(true);
    try {
      const saved =
        mode === "edit" && recipeId
          ? await updateRecipe(recipeId, payload)
          : await createRecipe(payload);

      showToast(
        mode === "edit" ? "Rezept aktualisiert" : "Rezept im Kochbuch gespeichert"
      );
      router.push(`/recipes/${saved.id}`);
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Rezept konnte nicht gespeichert werden."
      );
      setSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-8">
      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--danger-red-soft)] border border-red-200 p-4 text-sm font-medium text-[var(--danger-red)]"
        >
          {errorMsg}
        </div>
      )}

      {/* 1. Grunddaten & Foto */}
      <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7 shadow-xs space-y-5">
        <h2 className="font-editorial text-xl font-semibold text-[var(--ink-primary)]">
          Grunddaten &amp; Foto
        </h2>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="recipe-title" className="block text-sm font-semibold">
              Rezepttitel <span aria-hidden="true">*</span>
            </label>
            <input
              id="recipe-title"
              type="text"
              required
              value={form.title}
              onChange={(e) => setForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="z. B. Brokkoli-Kartoffel-Auflauf"
              className="w-full min-h-[48px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
            />
          </div>

          <div className="md:col-span-2 space-y-1.5">
            <label htmlFor="recipe-description" className="block text-sm font-semibold">
              Kurze Beschreibung
            </label>
            <textarea
              id="recipe-description"
              rows={2}
              value={form.description ?? ""}
              onChange={(e) =>
                setForm((p) => ({ ...p, description: e.target.value || null }))
              }
              placeholder="Worum geht es bei dem Gericht?"
              className="w-full p-3.5 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="recipe-category" className="block text-sm font-semibold">
              Kategorie
            </label>
            <select
              id="recipe-category"
              value={form.category}
              onChange={(e) => setForm((p) => ({ ...p, category: e.target.value }))}
              className="w-full min-h-[48px] px-3.5 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
            >
              {RECIPE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label htmlFor="recipe-servings" className="block text-sm font-semibold">
                Portionen
              </label>
              <input
                id="recipe-servings"
                type="number"
                min={1}
                max={40}
                value={form.base_servings}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    base_servings: Math.max(1, Number(e.target.value) || 4),
                  }))
                }
                className="w-full min-h-[48px] px-3 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50 tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="recipe-prep" className="block text-sm font-semibold">
                Arbeit (Min.)
              </label>
              <input
                id="recipe-prep"
                type="number"
                min={0}
                value={form.prep_time_min ?? ""}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    prep_time_min: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="w-full min-h-[48px] px-3 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50 tabular-nums"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="recipe-total" className="block text-sm font-semibold">
                Gesamt (Min.)
              </label>
              <input
                id="recipe-total"
                type="number"
                min={0}
                value={form.total_time_min ?? ""}
                onChange={(e) =>
                  setForm((p) => ({
                    ...p,
                    total_time_min: e.target.value ? Number(e.target.value) : null,
                  }))
                }
                className="w-full min-h-[48px] px-3 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50 tabular-nums"
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="recipe-source-name" className="block text-sm font-semibold">
              Quelle (Name / Buch)
            </label>
            <input
              id="recipe-source-name"
              type="text"
              value={form.source_name ?? ""}
              onChange={(e) =>
                setForm((p) => ({ ...p, source_name: e.target.value || null }))
              }
              placeholder="z. B. Cookidoo, Zaubertopf, Eigenes Rezept"
              className="w-full min-h-[48px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="recipe-source-url" className="block text-sm font-semibold">
              Original-Link (optional)
            </label>
            <input
              id="recipe-source-url"
              type="url"
              value={form.source_url ?? ""}
              onChange={(e) =>
                setForm((p) => ({ ...p, source_url: e.target.value || null }))
              }
              placeholder="https://..."
              autoCapitalize="none"
              spellCheck={false}
              className="w-full min-h-[48px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
            />
          </div>

          {/* Foto Upload & URL */}
          <div className="md:col-span-2 space-y-2">
            <label htmlFor="recipe-image-url" className="block text-sm font-semibold">
              Rezeptfoto (Upload oder Bild-URL)
            </label>
            <div className="flex flex-col sm:flex-row gap-3 items-start sm:items-center">
              <input
                id="recipe-image-url"
                type="text"
                value={form.image_url ?? ""}
                onChange={(e) =>
                  setForm((p) => ({ ...p, image_url: e.target.value || null }))
                }
                placeholder="/images/recipes/... oder https://..."
                className="flex-1 w-full min-h-[48px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
              />
              <label className="min-h-[48px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-subtle)] hover:bg-[var(--border-warm)]/60 text-sm font-semibold flex items-center gap-2 cursor-pointer shrink-0">
                <Upload className="w-4 h-4" aria-hidden="true" />
                <span>{uploadingImage ? "Lädt hoch…" : "Foto hochladen"}</span>
                <input
                  type="file"
                  accept="image/*"
                  className="visually-hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) void handleImageUpload(file);
                  }}
                />
              </label>
            </div>
            {form.image_url && (
              <div className="mt-2 relative w-44 aspect-[4/3] rounded-2xl overflow-hidden border border-[var(--border-warm)]">
                <img
                  src={form.image_url}
                  alt="Rezept-Vorschau"
                  className="w-full h-full object-cover"
                />
              </div>
            )}
          </div>

          {/* Flags */}
          <div className="md:col-span-2 flex flex-wrap gap-4 pt-2">
            <label className="inline-flex items-center gap-2.5 min-h-[44px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/60 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_thermomix}
                onChange={(e) =>
                  setForm((p) => ({ ...p, is_thermomix: e.target.checked }))
                }
                className="brand-checkbox w-5 h-5"
              />
              <span className="text-sm font-semibold">Thermomix-Rezept</span>
            </label>

            <label className="inline-flex items-center gap-2.5 min-h-[44px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/60 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_favorite}
                onChange={(e) =>
                  setForm((p) => ({ ...p, is_favorite: e.target.checked }))
                }
                className="brand-checkbox w-5 h-5"
              />
              <span className="text-sm font-semibold">Favorit</span>
            </label>

            <label className="inline-flex items-center gap-2.5 min-h-[44px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/60 cursor-pointer">
              <input
                type="checkbox"
                checked={form.is_kid_friendly}
                onChange={(e) =>
                  setForm((p) => ({ ...p, is_kid_friendly: e.target.checked }))
                }
                className="brand-checkbox w-5 h-5"
              />
              <span className="text-sm font-semibold">Kind-tauglich</span>
            </label>
          </div>

          {/* Tags */}
          <div className="md:col-span-2 space-y-2">
            <label htmlFor="recipe-tag-input" className="block text-sm font-semibold">
              Tags
            </label>
            <div className="flex gap-2">
              <input
                id="recipe-tag-input"
                type="text"
                value={tagInput}
                onChange={(e) => setTagInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === ",") {
                    if (e.nativeEvent.isComposing || e.keyCode === 229) return;
                    e.preventDefault();
                    addTag(tagInput);
                  }
                }}
                placeholder="Tag hinzufügen (z. B. Schnell <30 Min., Ofen, Vegetarisch)"
                className="flex-1 min-h-[44px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
              />
              <button
                type="button"
                onClick={() => addTag(tagInput)}
                className="min-h-[44px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-subtle)] text-sm font-semibold cursor-pointer"
              >
                + Tag
              </button>
            </div>
            {form.tags.length > 0 && (
              <div className="flex flex-wrap gap-1.5 pt-1">
                {form.tags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() =>
                      setForm((p) => ({
                        ...p,
                        tags: p.tags.filter((t) => t !== tag),
                      }))
                    }
                    className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
                  >
                    <span>#{tag}</span>
                    <X className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      </section>

      {/* 2. Zutaten */}
      <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[var(--ink-primary)]">
              Zutaten ({form.ingredients.length})
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              Der Skalierungstyp bestimmt, wie sich Mengen beim Hoch- und Runterrechnen
              verhalten.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setForm((p) => ({
                ...p,
                ingredients: [
                  ...p.ingredients,
                  createEmptyIngredient(p.ingredients.length + 1),
                ],
              }))
            }
            className="min-h-[44px] px-4 rounded-2xl bg-[var(--bg-subtle)] hover:bg-[var(--border-warm)]/60 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Zutat</span>
          </button>
        </div>

        <div className="space-y-3">
          {form.ingredients.map((ing, idx) => (
            <div
              key={ing.id ?? idx}
              className="rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/45 p-3.5 sm:p-4 space-y-3"
            >
              <div className="grid grid-cols-12 gap-2.5">
                <div className="col-span-4 sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                    Menge
                  </label>
                  <input
                    type="number"
                    step="any"
                    min={0}
                    disabled={ing.scaling_type === "to_taste"}
                    value={ing.amount ?? ""}
                    onChange={(e) =>
                      updateIngredient(idx, {
                        amount: e.target.value ? Number(e.target.value) : null,
                      })
                    }
                    placeholder={ing.scaling_type === "to_taste" ? "—" : "500"}
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-[var(--border-warm)] bg-white tabular-nums disabled:opacity-50"
                  />
                </div>

                <div className="col-span-8 sm:col-span-2">
                  <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                    Einheit
                  </label>
                  <select
                    value={ing.unit ?? ""}
                    onChange={(e) => updateIngredient(idx, { unit: e.target.value })}
                    className="w-full min-h-[42px] px-2 rounded-xl border border-[var(--border-warm)] bg-white"
                  >
                    {STANDARD_UNITS.map((u) => (
                      <option key={u || "_empty"} value={u}>
                        {u || "(ohne)"}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-12 sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                    Zutat *
                  </label>
                  <input
                    type="text"
                    required
                    value={ing.name}
                    onChange={(e) => updateIngredient(idx, { name: e.target.value })}
                    placeholder="z. B. Kartoffeln"
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-warm)] bg-white"
                  />
                </div>

                <div className="col-span-12 sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                    Skalierungslogik
                  </label>
                  <select
                    value={ing.scaling_type}
                    onChange={(e) =>
                      updateIngredient(idx, {
                        scaling_type: e.target.value as ScalingType,
                      })
                    }
                    className="w-full min-h-[42px] px-2.5 rounded-xl border border-[var(--border-warm)] bg-white text-sm"
                  >
                    {(Object.keys(SCALING_TYPE_LABELS) as ScalingType[]).map((key) => (
                      <option key={key} value={key}>
                        {SCALING_TYPE_LABELS[key]}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="col-span-6 sm:col-span-4">
                  <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                    Gruppe (optional)
                  </label>
                  <input
                    type="text"
                    value={ing.group_name ?? ""}
                    onChange={(e) =>
                      updateIngredient(idx, { group_name: e.target.value || null })
                    }
                    placeholder="z. B. Für die Soße"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-warm)] bg-white text-sm"
                  />
                </div>

                <div className="col-span-6 sm:col-span-5">
                  <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                    Vorbereitungshinweis (optional)
                  </label>
                  <input
                    type="text"
                    value={ing.preparation_note ?? ""}
                    onChange={(e) =>
                      updateIngredient(idx, {
                        preparation_note: e.target.value || null,
                      })
                    }
                    placeholder="z. B. geschält & gewürfelt"
                    className="w-full min-h-[40px] px-3 rounded-xl border border-[var(--border-warm)] bg-white text-sm"
                  />
                </div>

                <div className="col-span-12 sm:col-span-3 flex items-end justify-end gap-1.5">
                  <button
                    type="button"
                    aria-label="Zutat nach oben"
                    onClick={() => moveIngredient(idx, -1)}
                    disabled={idx === 0}
                    className="min-w-[38px] min-h-[38px] rounded-xl border border-[var(--border-warm)] bg-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowUp className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Zutat nach unten"
                    onClick={() => moveIngredient(idx, 1)}
                    disabled={idx === form.ingredients.length - 1}
                    className="min-w-[38px] min-h-[38px] rounded-xl border border-[var(--border-warm)] bg-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  >
                    <ArrowDown className="w-4 h-4" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label="Zutat löschen"
                    onClick={() => removeIngredient(idx)}
                    disabled={form.ingredients.length <= 1}
                    className="min-w-[38px] min-h-[38px] rounded-xl border border-red-200 bg-red-50 text-red-700 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* 3. Zubereitungsschritte */}
      <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7 shadow-xs space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-editorial text-xl font-semibold text-[var(--ink-primary)]">
              Zubereitungsschritte ({form.steps.length})
            </h2>
            <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
              Verknüpfte Zutaten erscheinen im Kochmodus direkt über dem jeweiligen
              Schritt.
            </p>
          </div>

          <button
            type="button"
            onClick={() =>
              setForm((p) => ({
                ...p,
                steps: [...p.steps, createEmptyStep(p.steps.length + 1)],
              }))
            }
            className="min-h-[44px] px-4 rounded-2xl bg-[var(--bg-subtle)] hover:bg-[var(--border-warm)]/60 text-sm font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-4 h-4" aria-hidden="true" />
            <span>Schritt</span>
          </button>
        </div>

        <div className="space-y-4">
          {form.steps.map((step, idx) => {
            const stepKey = step.id ?? String(idx);
            const hasTm = Boolean(step.tm_settings);
            const linksExpanded = Boolean(expandedStepLinks[stepKey]);

            return (
              <div
                key={stepKey}
                className="rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/45 p-4 space-y-3"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-2 font-bold text-sm text-[var(--brand-terracotta)]">
                    <span className="w-7 h-7 rounded-full bg-[var(--brand-terracotta)] text-white flex items-center justify-center text-xs tabular-nums">
                      {idx + 1}
                    </span>
                    <span>Schritt {idx + 1}</span>
                  </span>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => moveStep(idx, -1)}
                      disabled={idx === 0}
                      aria-label="Schritt nach oben"
                      className="min-w-[36px] min-h-[36px] rounded-xl border border-[var(--border-warm)] bg-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowUp className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveStep(idx, 1)}
                      disabled={idx === form.steps.length - 1}
                      aria-label="Schritt nach unten"
                      className="min-w-[36px] min-h-[36px] rounded-xl border border-[var(--border-warm)] bg-white flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      <ArrowDown className="w-4 h-4" aria-hidden="true" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeStep(idx)}
                      disabled={form.steps.length <= 1}
                      aria-label="Schritt löschen"
                      className="min-w-[36px] min-h-[36px] rounded-xl border border-red-200 bg-red-50 text-red-700 flex items-center justify-center disabled:opacity-40 cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="sm:col-span-2">
                    <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                      Schritttitel (optional)
                    </label>
                    <input
                      type="text"
                      value={step.title ?? ""}
                      onChange={(e) =>
                        updateStep(idx, { title: e.target.value || null })
                      }
                      placeholder="z. B. Zwiebeln andünsten"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-warm)] bg-white"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                      Timer (Sekunden)
                    </label>
                    <input
                      type="number"
                      min={0}
                      value={step.timer_seconds ?? ""}
                      onChange={(e) =>
                        updateStep(idx, {
                          timer_seconds: e.target.value
                            ? Number(e.target.value)
                            : null,
                        })
                      }
                      placeholder="z. B. 300 (= 5 Min.)"
                      className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border-warm)] bg-white tabular-nums"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold text-[var(--ink-secondary)] mb-1">
                    Anleitung *
                  </label>
                  <textarea
                    required
                    rows={3}
                    value={step.instruction}
                    onChange={(e) =>
                      updateStep(idx, { instruction: e.target.value })
                    }
                    placeholder="Beschreibe diesen Schritt klar und verständlich…"
                    className="w-full p-3 rounded-xl border border-[var(--border-warm)] bg-white"
                  />
                </div>

                {/* Thermomix Toggle & Parameter */}
                <div className="rounded-xl border border-[var(--border-warm)] bg-white p-3 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="inline-flex items-center gap-2 text-xs sm:text-sm font-semibold text-[var(--tm-sage)] cursor-pointer">
                      <input
                        type="checkbox"
                        checked={hasTm}
                        onChange={(e) =>
                          updateStep(idx, {
                            tm_settings: e.target.checked
                              ? {
                                  time_sec: step.timer_seconds ?? 180,
                                  temp: "100 °C",
                                  speed: "1",
                                  reverse: false,
                                  mode: null,
                                }
                              : null,
                          })
                        }
                        className="brand-checkbox w-4 h-4"
                      />
                      <Sparkles className="w-4 h-4" aria-hidden="true" />
                      <span>Thermomix-Einstellungen für diesen Schritt</span>
                    </label>

                    <ThermomixBadgeBar settings={step.tm_settings} />
                  </div>

                  {hasTm && step.tm_settings && (
                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5 pt-1">
                      <div>
                        <label className="block text-[11px] text-[var(--ink-secondary)] mb-0.5">
                          Zeit (Sek.)
                        </label>
                        <input
                          type="number"
                          min={0}
                          value={step.tm_settings.time_sec ?? ""}
                          onChange={(e) => {
                            const val = e.target.value ? Number(e.target.value) : null;
                            updateStep(idx, {
                              tm_settings: { ...step.tm_settings!, time_sec: val },
                              timer_seconds: val ?? step.timer_seconds,
                            });
                          }}
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--border-warm)] text-sm tabular-nums"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--ink-secondary)] mb-0.5">
                          Temperatur
                        </label>
                        <input
                          type="text"
                          value={step.tm_settings.temp ?? ""}
                          onChange={(e) =>
                            updateStep(idx, {
                              tm_settings: {
                                ...step.tm_settings!,
                                temp: e.target.value || null,
                              },
                            })
                          }
                          placeholder="100 °C / Varoma"
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--border-warm)] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--ink-secondary)] mb-0.5">
                          Stufe
                        </label>
                        <input
                          type="text"
                          value={step.tm_settings.speed ?? ""}
                          onChange={(e) =>
                            updateStep(idx, {
                              tm_settings: {
                                ...step.tm_settings!,
                                speed: e.target.value || null,
                              },
                            })
                          }
                          placeholder="1 / Sanftrührstufe"
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--border-warm)] text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] text-[var(--ink-secondary)] mb-0.5">
                          Modus (opt.)
                        </label>
                        <input
                          type="text"
                          value={step.tm_settings.mode ?? ""}
                          onChange={(e) =>
                            updateStep(idx, {
                              tm_settings: {
                                ...step.tm_settings!,
                                mode: e.target.value || null,
                              },
                            })
                          }
                          placeholder="Teigstufe"
                          className="w-full min-h-[38px] px-2.5 rounded-lg border border-[var(--border-warm)] text-sm"
                        />
                      </div>
                      <label className="flex items-center gap-2 pt-4 text-xs font-semibold cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(step.tm_settings.reverse)}
                          onChange={(e) =>
                            updateStep(idx, {
                              tm_settings: {
                                ...step.tm_settings!,
                                reverse: e.target.checked,
                              },
                            })
                          }
                          className="brand-checkbox w-4 h-4"
                        />
                        <span>Linkslauf</span>
                      </label>
                    </div>
                  )}
                </div>

                {/* Schritt-Zutaten Verknüpfung */}
                <div className="rounded-xl border border-[var(--border-warm)] bg-white p-3">
                  <button
                    type="button"
                    onClick={() =>
                      setExpandedStepLinks((prev) => ({
                        ...prev,
                        [stepKey]: !linksExpanded,
                      }))
                    }
                    className="w-full flex items-center justify-between text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
                  >
                    <span>
                      Zutaten für diesen Schritt verknüpfen (
                      {step.ingredient_refs.length} gewählt)
                    </span>
                    {linksExpanded ? (
                      <ChevronUp className="w-4 h-4" aria-hidden="true" />
                    ) : (
                      <ChevronDown className="w-4 h-4" aria-hidden="true" />
                    )}
                  </button>

                  {linksExpanded && (
                    <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2">
                      {form.ingredients
                        .filter((ing) => ing.id && ing.name.trim())
                        .map((ing) => {
                          const ref = step.ingredient_refs.find(
                            (r) => r.ingredient_id === ing.id
                          );
                          const isLinked = Boolean(ref);
                          return (
                            <div
                              key={ing.id}
                              className={cn(
                                "flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs",
                                isLinked
                                  ? "bg-[var(--brand-terracotta-soft)]/50 border-[var(--brand-terracotta)]/40"
                                  : "bg-[var(--bg-canvas)]/50 border-[var(--border-warm)]"
                              )}
                            >
                              <label className="flex items-center gap-2 flex-1 cursor-pointer">
                                <input
                                  type="checkbox"
                                  checked={isLinked}
                                  onChange={() =>
                                    toggleStepIngredientRef(idx, ing.id!)
                                  }
                                  className="brand-checkbox w-4 h-4"
                                />
                                <span className="font-medium truncate">{ing.name}</span>
                              </label>
                              {isLinked && ref && (
                                <select
                                  aria-label={`Anteil für ${ing.name}`}
                                  value={ref.fraction}
                                  onChange={(e) =>
                                    updateStepIngredientFraction(
                                      idx,
                                      ing.id!,
                                      Number(e.target.value)
                                    )
                                  }
                                  className="rounded-lg border border-[var(--border-warm)] bg-white px-1.5 py-1 text-xs"
                                >
                                  <option value={1}>100 %</option>
                                  <option value={0.5}>50 % (½)</option>
                                  <option value={0.25}>25 % (¼)</option>
                                </select>
                              )}
                            </div>
                          );
                        })}
                    </div>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. Unsere Notizen */}
      <section className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-5 sm:p-7 shadow-xs space-y-2">
        <label
          htmlFor="recipe-notes"
          className="block font-editorial text-xl font-semibold text-[var(--ink-primary)]"
        >
          Unsere Notizen
        </label>
        <textarea
          id="recipe-notes"
          rows={3}
          value={form.notes ?? ""}
          onChange={(e) =>
            setForm((p) => ({ ...p, notes: e.target.value || null }))
          }
          placeholder="Persönliche Anpassungen, Tipps oder Backzeit-Hinweise…"
          className="w-full p-3.5 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
        />
      </section>

      {/* Submit Bar */}
      <div className="flex flex-wrap items-center justify-end gap-3">
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            className="min-h-[50px] px-5 rounded-2xl border border-[var(--border-warm)] bg-white font-semibold text-sm cursor-pointer"
          >
            Abbrechen
          </button>
        )}
        <button
          type="submit"
          disabled={saving}
          className="min-h-[52px] px-7 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white font-semibold text-base flex items-center gap-2 shadow-sm transition-colors disabled:opacity-60 cursor-pointer"
        >
          <Save className="w-5 h-5" aria-hidden="true" />
          <span>
            {saving
              ? "Speichert…"
              : submitLabel ||
                (mode === "edit"
                  ? "Änderungen speichern"
                  : "Im Kochbuch speichern")}
          </span>
        </button>
      </div>
    </form>
  );
}
