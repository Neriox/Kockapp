export type ScalingType = "linear" | "discrete" | "spice" | "fixed" | "to_taste";

export const SCALING_TYPE_LABELS: Record<ScalingType, string> = {
  linear: "Linear (Gewicht / Volumen)",
  discrete: "Stückzahl (Eier, Zwiebeln, Dosen)",
  spice: "Gewürze / Öl / Prisen (geschützt)",
  fixed: "Fix (Form / Blech)",
  to_taste: "Nach Geschmack",
};

export const RECIPE_CATEGORIES = [
  "Hauptgericht",
  "Auflauf",
  "Suppe & Eintopf",
  "Pasta",
  "Salat",
  "Backen & Süßes",
  "Beilage",
  "Snack & Dip",
] as const;

export type RecipeCategory = (typeof RECIPE_CATEGORIES)[number];

export const STANDARD_UNITS = [
  "g",
  "kg",
  "ml",
  "l",
  "Stück",
  "EL",
  "TL",
  "Prise",
  "Bund",
  "Dose",
  "Packung",
  "Zehe",
  "Scheibe",
  "",
] as const;

export type StandardUnit = (typeof STANDARD_UNITS)[number];

export interface ThermomixSettings {
  time_sec?: number | null;
  temp?: string | null;
  speed?: string | null;
  reverse?: boolean;
  mode?: string | null;
}

export interface StepIngredientRef {
  ingredient_id: string;
  fraction: number;
}

export interface CookbookIngredient {
  id: string;
  recipe_id: string;
  sort_order: number;
  group_name: string | null;
  name: string;
  normalized_name: string;
  amount: number | null;
  unit: string | null;
  scaling_type: ScalingType;
  min_amount: number | null;
  preparation_note: string | null;
}

export interface CookbookStep {
  id: string;
  recipe_id: string;
  step_number: number;
  title: string | null;
  instruction: string;
  tm_settings: ThermomixSettings | null;
  timer_seconds: number | null;
  ingredient_refs: StepIngredientRef[];
}

export interface CookbookRecipe {
  id: string;
  title: string;
  description: string | null;
  image_url: string | null;
  source_url: string | null;
  source_name: string | null;
  base_servings: number;
  prep_time_min: number | null;
  total_time_min: number | null;
  is_thermomix: boolean;
  category: string;
  tags: string[];
  notes: string | null;
  is_favorite: boolean;
  is_kid_friendly: boolean;
  cooked_count: number;
  last_cooked_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
}

export interface CookbookRecipeWithDetails extends CookbookRecipe {
  ingredients: CookbookIngredient[];
  steps: CookbookStep[];
}

export interface IngredientInput {
  id?: string;
  sort_order: number;
  group_name: string | null;
  name: string;
  normalized_name: string;
  amount: number | null;
  unit: string | null;
  scaling_type: ScalingType;
  min_amount: number | null;
  preparation_note: string | null;
}

export interface StepInput {
  id?: string;
  step_number: number;
  title: string | null;
  instruction: string;
  tm_settings: ThermomixSettings | null;
  timer_seconds: number | null;
  ingredient_refs: StepIngredientRef[];
}

export interface RecipeFormInput {
  title: string;
  description: string | null;
  image_url: string | null;
  source_url: string | null;
  source_name: string | null;
  base_servings: number;
  prep_time_min: number | null;
  total_time_min: number | null;
  is_thermomix: boolean;
  category: string;
  tags: string[];
  notes: string | null;
  is_favorite: boolean;
  is_kid_friendly: boolean;
  ingredients: IngredientInput[];
  steps: StepInput[];
}

export interface FamilyOsOpenItem {
  id: string;
  title: string;
  completed?: boolean;
  shopping_category?: string | null;
  notes?: string | null;
}
