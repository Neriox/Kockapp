import type { SupabaseClient } from "@supabase/supabase-js";
import type {
  CookbookIngredient,
  CookbookRecipe,
  CookbookRecipeWithDetails,
  CookbookStep,
  RecipeFormInput,
} from "@/types/cookbook";
import crypto from "node:crypto";

type DbRecipeRow = CookbookRecipe;
type DbIngredientRow = CookbookIngredient;
type DbStepRow = CookbookStep;

export async function listRecipesFromSupabase(
  supabase: SupabaseClient
): Promise<CookbookRecipeWithDetails[]> {
  const { data: recipes, error: recipesError } = await supabase
    .from("cookbook_recipes")
    .select("*")
    .order("updated_at", { ascending: false });

  if (recipesError) {
    throw new Error(`Rezepte konnten nicht geladen werden: ${recipesError.message}`);
  }
  if (!recipes || recipes.length === 0) {
    return [];
  }

  const recipeIds = (recipes as DbRecipeRow[]).map((r) => r.id);

  const [{ data: ingredients, error: ingError }, { data: steps, error: stepError }] =
    await Promise.all([
      supabase
        .from("cookbook_ingredients")
        .select("*")
        .in("recipe_id", recipeIds)
        .order("sort_order", { ascending: true }),
      supabase
        .from("cookbook_steps")
        .select("*")
        .in("recipe_id", recipeIds)
        .order("step_number", { ascending: true }),
    ]);

  if (ingError) {
    throw new Error(`Zutaten konnten nicht geladen werden: ${ingError.message}`);
  }
  if (stepError) {
    throw new Error(`Schritte konnten nicht geladen werden: ${stepError.message}`);
  }

  const ingByRecipe = new Map<string, CookbookIngredient[]>();
  for (const ing of (ingredients ?? []) as DbIngredientRow[]) {
    const list = ingByRecipe.get(ing.recipe_id) ?? [];
    list.push({
      ...ing,
      amount: ing.amount !== null ? Number(ing.amount) : null,
      min_amount: ing.min_amount !== null ? Number(ing.min_amount) : null,
    });
    ingByRecipe.set(ing.recipe_id, list);
  }

  const stepByRecipe = new Map<string, CookbookStep[]>();
  for (const step of (steps ?? []) as DbStepRow[]) {
    const list = stepByRecipe.get(step.recipe_id) ?? [];
    list.push({
      ...step,
      ingredient_refs: Array.isArray(step.ingredient_refs) ? step.ingredient_refs : [],
    });
    stepByRecipe.set(step.recipe_id, list);
  }

  return (recipes as DbRecipeRow[]).map((recipe) => ({
    ...recipe,
    tags: Array.isArray(recipe.tags) ? recipe.tags : [],
    ingredients: ingByRecipe.get(recipe.id) ?? [],
    steps: stepByRecipe.get(recipe.id) ?? [],
  }));
}

export async function getRecipeByIdFromSupabase(
  supabase: SupabaseClient,
  id: string
): Promise<CookbookRecipeWithDetails | null> {
  const { data: recipe, error } = await supabase
    .from("cookbook_recipes")
    .select("*")
    .eq("id", id)
    .maybeSingle();

  if (error) {
    throw new Error(`Rezept konnte nicht geladen werden: ${error.message}`);
  }
  if (!recipe) {
    return null;
  }

  const [{ data: ingredients, error: ingError }, { data: steps, error: stepError }] =
    await Promise.all([
      supabase
        .from("cookbook_ingredients")
        .select("*")
        .eq("recipe_id", id)
        .order("sort_order", { ascending: true }),
      supabase
        .from("cookbook_steps")
        .select("*")
        .eq("recipe_id", id)
        .order("step_number", { ascending: true }),
    ]);

  if (ingError) throw new Error(ingError.message);
  if (stepError) throw new Error(stepError.message);

  return {
    ...(recipe as DbRecipeRow),
    tags: Array.isArray((recipe as DbRecipeRow).tags) ? (recipe as DbRecipeRow).tags : [],
    ingredients: ((ingredients ?? []) as DbIngredientRow[]).map((ing) => ({
      ...ing,
      amount: ing.amount !== null ? Number(ing.amount) : null,
      min_amount: ing.min_amount !== null ? Number(ing.min_amount) : null,
    })),
    steps: ((steps ?? []) as DbStepRow[]).map((step) => ({
      ...step,
      ingredient_refs: Array.isArray(step.ingredient_refs) ? step.ingredient_refs : [],
    })),
  };
}

function remapIngredientAndStepIds(recipeId: string, input: RecipeFormInput) {
  const idMap = new Map<string, string>();
  const ingredientsPayload = input.ingredients.map((ing, idx) => {
    const oldId = ing.id;
    const newId =
      oldId && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(oldId)
        ? oldId
        : crypto.randomUUID();
    if (oldId) {
      idMap.set(oldId, newId);
    }
    return {
      id: newId,
      recipe_id: recipeId,
      sort_order: ing.sort_order ?? idx + 1,
      group_name: ing.group_name || null,
      name: ing.name,
      normalized_name: ing.normalized_name.toLowerCase().trim(),
      amount: ing.amount,
      unit: ing.unit ?? "",
      scaling_type: ing.scaling_type,
      min_amount: ing.min_amount,
      preparation_note: ing.preparation_note || null,
    };
  });

  const stepsPayload = input.steps.map((step, idx) => ({
    id:
      step.id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(step.id)
        ? step.id
        : crypto.randomUUID(),
    recipe_id: recipeId,
    step_number: step.step_number ?? idx + 1,
    title: step.title || null,
    instruction: step.instruction,
    tm_settings: step.tm_settings,
    timer_seconds: step.timer_seconds,
    ingredient_refs: (step.ingredient_refs ?? [])
      .map((ref) => ({
        ingredient_id: idMap.get(ref.ingredient_id) ?? ref.ingredient_id,
        fraction: ref.fraction || 1,
      }))
      .filter((ref) => ingredientsPayload.some((ing) => ing.id === ref.ingredient_id)),
  }));

  return { ingredientsPayload, stepsPayload };
}

export async function createRecipeInSupabase(
  supabase: SupabaseClient,
  userId: string | null,
  input: RecipeFormInput
): Promise<CookbookRecipeWithDetails> {
  const { data: created, error } = await supabase
    .from("cookbook_recipes")
    .insert({
      title: input.title,
      description: input.description,
      image_url: input.image_url,
      source_url: input.source_url,
      source_name: input.source_name,
      base_servings: input.base_servings,
      prep_time_min: input.prep_time_min,
      total_time_min: input.total_time_min,
      is_thermomix: input.is_thermomix,
      category: input.category,
      tags: input.tags,
      notes: input.notes,
      is_favorite: input.is_favorite,
      is_kid_friendly: input.is_kid_friendly,
      created_by: userId,
    })
    .select("*")
    .single();

  if (error || !created) {
    throw new Error(`Rezept konnte nicht gespeichert werden: ${error?.message}`);
  }

  const recipeId = (created as DbRecipeRow).id;
  const { ingredientsPayload, stepsPayload } = remapIngredientAndStepIds(recipeId, input);

  if (ingredientsPayload.length > 0) {
    const { error: ingError } = await supabase
      .from("cookbook_ingredients")
      .insert(ingredientsPayload);
    if (ingError) throw new Error(ingError.message);
  }

  if (stepsPayload.length > 0) {
    const { error: stepError } = await supabase.from("cookbook_steps").insert(stepsPayload);
    if (stepError) throw new Error(stepError.message);
  }

  const full = await getRecipeByIdFromSupabase(supabase, recipeId);
  if (!full) throw new Error("Gespeichertes Rezept konnte nicht geladen werden.");
  return full;
}

export async function updateRecipeInSupabase(
  supabase: SupabaseClient,
  id: string,
  input: RecipeFormInput
): Promise<CookbookRecipeWithDetails> {
  const { error } = await supabase
    .from("cookbook_recipes")
    .update({
      title: input.title,
      description: input.description,
      image_url: input.image_url,
      source_url: input.source_url,
      source_name: input.source_name,
      base_servings: input.base_servings,
      prep_time_min: input.prep_time_min,
      total_time_min: input.total_time_min,
      is_thermomix: input.is_thermomix,
      category: input.category,
      tags: input.tags,
      notes: input.notes,
      is_favorite: input.is_favorite,
      is_kid_friendly: input.is_kid_friendly,
    })
    .eq("id", id);

  if (error) {
    throw new Error(`Rezept konnte nicht aktualisiert werden: ${error.message}`);
  }

  const { ingredientsPayload, stepsPayload } = remapIngredientAndStepIds(id, input);

  await supabase.from("cookbook_ingredients").delete().eq("recipe_id", id);
  await supabase.from("cookbook_steps").delete().eq("recipe_id", id);

  if (ingredientsPayload.length > 0) {
    const { error: ingError } = await supabase
      .from("cookbook_ingredients")
      .insert(ingredientsPayload);
    if (ingError) throw new Error(ingError.message);
  }

  if (stepsPayload.length > 0) {
    const { error: stepError } = await supabase.from("cookbook_steps").insert(stepsPayload);
    if (stepError) throw new Error(stepError.message);
  }

  const full = await getRecipeByIdFromSupabase(supabase, id);
  if (!full) throw new Error("Aktualisiertes Rezept nicht gefunden.");
  return full;
}
