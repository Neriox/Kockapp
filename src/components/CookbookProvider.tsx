"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import type {
  CookbookRecipeWithDetails,
  FamilyOsOpenItem,
  RecipeFormInput,
} from "@/types/cookbook";
import { SEED_RECIPES } from "@/lib/seed-recipes";
import {
  planShoppingListSync,
  type ShoppingTransferItem,
} from "@/lib/familyos-sync";

const STORAGE_RECIPES_KEY = "kockapp.demo.recipes.v1";
const STORAGE_SHOPPING_KEY = "kockapp.demo.familyos_shopping.v1";

interface CookbookContextValue {
  mode: "loading" | "demo" | "supabase";
  recipes: CookbookRecipeWithDetails[];
  loading: boolean;
  demoShoppingList: FamilyOsOpenItem[];
  refreshRecipes: () => Promise<void>;
  getRecipe: (id: string) => CookbookRecipeWithDetails | undefined;
  createRecipe: (input: RecipeFormInput) => Promise<CookbookRecipeWithDetails>;
  updateRecipe: (id: string, input: RecipeFormInput) => Promise<CookbookRecipeWithDetails>;
  deleteRecipe: (id: string) => Promise<void>;
  toggleFavorite: (id: string) => Promise<void>;
  toggleKidFriendly: (id: string) => Promise<void>;
  saveNotes: (id: string, notes: string | null) => Promise<void>;
  markAsCooked: (id: string, quickNote?: string) => Promise<void>;
  sendToFamilyOs: (
    items: ShoppingTransferItem[],
    recipeTitle?: string
  ) => Promise<{ addedCount: number; updatedCount: number }>;
  toggleDemoShoppingItem: (id: string) => void;
  clearCompletedDemoShopping: () => void;
  resetDemoData: () => void;
}

const CookbookContext = createContext<CookbookContextValue | null>(null);

export function useCookbook() {
  const ctx = useContext(CookbookContext);
  if (!ctx) {
    throw new Error("useCookbook muss innerhalb von CookbookProvider verwendet werden.");
  }
  return ctx;
}

function makeUuid(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID();
  }
  return `id-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

function buildRecipeFromInput(
  id: string,
  input: RecipeFormInput,
  existing?: CookbookRecipeWithDetails
): CookbookRecipeWithDetails {
  const now = new Date().toISOString();
  const idMap = new Map<string, string>();

  const ingredients = input.ingredients.map((ing, idx) => {
    const ingId = ing.id || makeUuid();
    if (ing.id) idMap.set(ing.id, ingId);
    return {
      id: ingId,
      recipe_id: id,
      sort_order: ing.sort_order ?? idx + 1,
      group_name: ing.group_name ?? null,
      name: ing.name,
      normalized_name: ing.normalized_name.toLowerCase().trim(),
      amount: ing.amount,
      unit: ing.unit ?? "",
      scaling_type: ing.scaling_type,
      min_amount: ing.min_amount ?? null,
      preparation_note: ing.preparation_note ?? null,
    };
  });

  const steps = input.steps.map((step, idx) => ({
    id: step.id || makeUuid(),
    recipe_id: id,
    step_number: step.step_number ?? idx + 1,
    title: step.title ?? null,
    instruction: step.instruction,
    tm_settings: step.tm_settings ?? null,
    timer_seconds: step.timer_seconds ?? null,
    ingredient_refs: (step.ingredient_refs ?? []).map((ref) => ({
      ingredient_id: idMap.get(ref.ingredient_id) ?? ref.ingredient_id,
      fraction: ref.fraction || 1,
    })),
  }));

  return {
    id,
    title: input.title,
    description: input.description ?? null,
    image_url: input.image_url ?? null,
    source_url: input.source_url ?? null,
    source_name: input.source_name ?? null,
    base_servings: input.base_servings || 4,
    prep_time_min: input.prep_time_min ?? null,
    total_time_min: input.total_time_min ?? null,
    is_thermomix: input.is_thermomix,
    category: input.category,
    tags: input.tags ?? [],
    notes: input.notes ?? null,
    is_favorite: input.is_favorite,
    is_kid_friendly: input.is_kid_friendly,
    cooked_count: existing?.cooked_count ?? 0,
    last_cooked_at: existing?.last_cooked_at ?? null,
    created_by: existing?.created_by ?? null,
    created_at: existing?.created_at ?? now,
    updated_at: now,
    ingredients,
    steps,
  };
}

export function CookbookProvider({ children }: { children: React.ReactNode }) {
  const [mode, setMode] = useState<"loading" | "demo" | "supabase">("loading");
  const [recipes, setRecipes] = useState<CookbookRecipeWithDetails[]>(SEED_RECIPES);
  const [demoShoppingList, setDemoShoppingList] = useState<FamilyOsOpenItem[]>([]);
  const [loading, setLoading] = useState(true);

  const persistDemoRecipes = useCallback((next: CookbookRecipeWithDetails[]) => {
    try {
      localStorage.setItem(STORAGE_RECIPES_KEY, JSON.stringify(next));
    } catch {
      // Speicher voll oder blockiert
    }
  }, []);

  const persistDemoShopping = useCallback((next: FamilyOsOpenItem[]) => {
    try {
      localStorage.setItem(STORAGE_SHOPPING_KEY, JSON.stringify(next));
    } catch {
      // ignore
    }
  }, []);

  const refreshRecipes = useCallback(async () => {
    try {
      const res = await fetch("/api/recipes", { cache: "no-store" });
      if (!res.ok) throw new Error("Fehler beim Laden");
      const data = await res.json();

      if (data.mode === "supabase") {
        setMode("supabase");
        setRecipes(data.recipes ?? []);
        setLoading(false);
        return;
      }

      setMode("demo");
      let storedRecipes: CookbookRecipeWithDetails[] | null = null;
      try {
        const raw = localStorage.getItem(STORAGE_RECIPES_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed) && parsed.length > 0) {
            storedRecipes = parsed;
          }
        }
        const rawShopping = localStorage.getItem(STORAGE_SHOPPING_KEY);
        if (rawShopping) {
          const parsedShopping = JSON.parse(rawShopping);
          if (Array.isArray(parsedShopping)) {
            setDemoShoppingList(parsedShopping);
          }
        }
      } catch {
        // ignore parse errors
      }

      if (storedRecipes) {
        setRecipes(storedRecipes);
      } else {
        setRecipes(SEED_RECIPES);
        persistDemoRecipes(SEED_RECIPES);
      }
    } catch {
      setMode("demo");
      setRecipes(SEED_RECIPES);
    } finally {
      setLoading(false);
    }
  }, [persistDemoRecipes]);

  useEffect(() => {
    let active = true;
    void (async () => {
      await Promise.resolve();
      if (!active) return;
      if (typeof window !== "undefined" && window.location.pathname.startsWith("/login")) {
        setLoading(false);
        return;
      }
      await refreshRecipes();
    })();
    return () => {
      active = false;
    };
  }, [refreshRecipes]);

  const getRecipe = useCallback(
    (id: string) => recipes.find((r) => r.id === id),
    [recipes]
  );

  const createRecipe = useCallback(
    async (input: RecipeFormInput): Promise<CookbookRecipeWithDetails> => {
      if (mode === "supabase") {
        const res = await fetch("/api/recipes", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Speichern fehlgeschlagen");
        const created = data.recipe as CookbookRecipeWithDetails;
        setRecipes((prev) => [created, ...prev]);
        return created;
      }

      const id = `rezept-${makeUuid()}`;
      const created = buildRecipeFromInput(id, input);
      setRecipes((prev) => {
        const next = [created, ...prev];
        persistDemoRecipes(next);
        return next;
      });
      return created;
    },
    [mode, persistDemoRecipes]
  );

  const updateRecipe = useCallback(
    async (id: string, input: RecipeFormInput): Promise<CookbookRecipeWithDetails> => {
      if (mode === "supabase") {
        const res = await fetch(`/api/recipes/${encodeURIComponent(id)}`, {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(input),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Aktualisieren fehlgeschlagen");
        const updated = data.recipe as CookbookRecipeWithDetails;
        setRecipes((prev) => prev.map((r) => (r.id === id ? updated : r)));
        return updated;
      }

      const existing = recipes.find((r) => r.id === id);
      const updated = buildRecipeFromInput(id, input, existing);
      setRecipes((prev) => {
        const next = prev.map((r) => (r.id === id ? updated : r));
        persistDemoRecipes(next);
        return next;
      });
      return updated;
    },
    [mode, persistDemoRecipes, recipes]
  );

  const deleteRecipe = useCallback(
    async (id: string) => {
      if (mode === "supabase") {
        const res = await fetch(`/api/recipes/${encodeURIComponent(id)}`, {
          method: "DELETE",
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Löschen fehlgeschlagen");
        }
      }
      setRecipes((prev) => {
        const next = prev.filter((r) => r.id !== id);
        if (mode !== "supabase") persistDemoRecipes(next);
        return next;
      });
    },
    [mode, persistDemoRecipes]
  );

  const toggleFavorite = useCallback(
    async (id: string) => {
      const target = recipes.find((r) => r.id === id);
      if (!target) return;
      const nextVal = !target.is_favorite;

      setRecipes((prev) => {
        const next = prev.map((r) =>
          r.id === id ? { ...r, is_favorite: nextVal } : r
        );
        if (mode !== "supabase") persistDemoRecipes(next);
        return next;
      });

      if (mode === "supabase") {
        await fetch(`/api/recipes/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_favorite: nextVal }),
        });
      }
    },
    [mode, persistDemoRecipes, recipes]
  );

  const toggleKidFriendly = useCallback(
    async (id: string) => {
      const target = recipes.find((r) => r.id === id);
      if (!target) return;
      const nextVal = !target.is_kid_friendly;

      setRecipes((prev) => {
        const next = prev.map((r) =>
          r.id === id ? { ...r, is_kid_friendly: nextVal } : r
        );
        if (mode !== "supabase") persistDemoRecipes(next);
        return next;
      });

      if (mode === "supabase") {
        await fetch(`/api/recipes/${encodeURIComponent(id)}`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ is_kid_friendly: nextVal }),
        });
      }
    },
    [mode, persistDemoRecipes, recipes]
  );

  const saveNotes = useCallback(
    async (id: string, notes: string | null) => {
      const clean = notes?.trim() ? notes.trim() : null;
      if (mode === "supabase") {
        const res = await fetch(`/api/recipes/${encodeURIComponent(id)}/notes`, {
          method: "PATCH",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes: clean }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Notiz konnte nicht gespeichert werden");
        }
      }
      setRecipes((prev) => {
        const next = prev.map((r) =>
          r.id === id
            ? { ...r, notes: clean, updated_at: new Date().toISOString() }
            : r
        );
        if (mode !== "supabase") persistDemoRecipes(next);
        return next;
      });
    },
    [mode, persistDemoRecipes]
  );

  const markAsCooked = useCallback(
    async (id: string, quickNote?: string) => {
      const nowIso = new Date().toISOString();
      if (mode === "supabase") {
        const res = await fetch(`/api/recipes/${encodeURIComponent(id)}/cooked`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ notes: quickNote }),
        });
        if (!res.ok) {
          const data = await res.json().catch(() => ({}));
          throw new Error(data.error || "Status konnte nicht aktualisiert werden");
        }
        const data = await res.json();
        setRecipes((prev) =>
          prev.map((r) =>
            r.id === id
              ? {
                  ...r,
                  cooked_count: data.cooked_count ?? r.cooked_count + 1,
                  last_cooked_at: data.last_cooked_at ?? nowIso,
                  notes: data.notes ?? r.notes,
                }
              : r
          )
        );
        return;
      }

      setRecipes((prev) => {
        const next = prev.map((r) => {
          if (r.id !== id) return r;
          const cleanNote = quickNote?.trim();
          const updatedNotes = cleanNote
            ? r.notes?.trim()
              ? `${r.notes.trim()}\n• ${cleanNote}`
              : cleanNote
            : r.notes;
          return {
            ...r,
            cooked_count: r.cooked_count + 1,
            last_cooked_at: nowIso,
            notes: updatedNotes,
          };
        });
        persistDemoRecipes(next);
        return next;
      });
    },
    [mode, persistDemoRecipes]
  );

  const sendToFamilyOs = useCallback(
    async (
      items: ShoppingTransferItem[],
      recipeTitle?: string
    ): Promise<{ addedCount: number; updatedCount: number }> => {
      if (mode === "supabase") {
        const res = await fetch("/api/familyos/shopping-list", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items, recipeTitle }),
        });
        const data = await res.json();
        if (!res.ok) {
          throw new Error(data.error || "FamilyOS-Sync fehlgeschlagen");
        }
        return {
          addedCount: data.addedCount ?? 0,
          updatedCount: data.updatedCount ?? 0,
        };
      }

      // Demo-Modus nutzt exakt dieselbe deterministische Merge-Logik wie Supabase!
      const openOnly = demoShoppingList.filter((item) => !item.completed);
      const plan = planShoppingListSync(openOnly, items, recipeTitle);

      let nextList = demoShoppingList.map((existing) => {
        const upd = plan.updates.find((u) => u.id === existing.id);
        if (!upd) return existing;
        return {
          ...existing,
          title: upd.newTitle,
          shopping_category: upd.shoppingCategory ?? existing.shopping_category ?? null,
          notes: upd.notes !== undefined ? upd.notes : existing.notes ?? null,
        };
      });

      const inserted: FamilyOsOpenItem[] = plan.inserts.map((ins) => ({
        id: `demo-task-${makeUuid()}`,
        title: ins.title,
        completed: false,
        shopping_category: ins.shoppingCategory,
        notes: ins.notes,
      }));

      nextList = [...nextList, ...inserted];
      setDemoShoppingList(nextList);
      persistDemoShopping(nextList);

      return plan.summary;
    },
    [demoShoppingList, mode, persistDemoShopping]
  );

  const toggleDemoShoppingItem = useCallback(
    (id: string) => {
      setDemoShoppingList((prev) => {
        const next = prev.map((item) =>
          item.id === id ? { ...item, completed: !item.completed } : item
        );
        persistDemoShopping(next);
        return next;
      });
    },
    [persistDemoShopping]
  );

  const clearCompletedDemoShopping = useCallback(() => {
    setDemoShoppingList((prev) => {
      const next = prev.filter((item) => !item.completed);
      persistDemoShopping(next);
      return next;
    });
  }, [persistDemoShopping]);

  const resetDemoData = useCallback(() => {
    setRecipes(SEED_RECIPES);
    setDemoShoppingList([]);
    persistDemoRecipes(SEED_RECIPES);
    persistDemoShopping([]);
  }, [persistDemoRecipes, persistDemoShopping]);

  return (
    <CookbookContext.Provider
      value={{
        mode,
        recipes,
        loading,
        demoShoppingList,
        refreshRecipes,
        getRecipe,
        createRecipe,
        updateRecipe,
        deleteRecipe,
        toggleFavorite,
        toggleKidFriendly,
        saveNotes,
        markAsCooked,
        sendToFamilyOs,
        toggleDemoShoppingItem,
        clearCompletedDemoShopping,
        resetDemoData,
      }}
    >
      {children}
    </CookbookContext.Provider>
  );
}
