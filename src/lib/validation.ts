import { z } from "zod";

export const ThermomixSettingsSchema = z
  .object({
    time_sec: z.number().int().min(0).nullable().optional(),
    temp: z.string().trim().max(40).nullable().optional(),
    speed: z.string().trim().max(40).nullable().optional(),
    reverse: z.boolean().optional(),
    mode: z.string().trim().max(60).nullable().optional(),
  })
  .nullable();

export const IngredientInputSchema = z.object({
  id: z.string().optional(),
  sort_order: z.number().int().min(0),
  group_name: z.string().trim().max(120).nullable().optional().transform((v) => v || null),
  name: z.string().trim().min(1, "Zutat benötigt einen Namen").max(200),
  normalized_name: z.string().trim().min(1).max(160),
  amount: z.number().min(0).nullable(),
  unit: z.string().trim().max(40).nullable().optional().transform((v) => v ?? ""),
  scaling_type: z.enum(["linear", "discrete", "spice", "fixed", "to_taste"]),
  min_amount: z.number().min(0).nullable().optional().transform((v) => v ?? null),
  preparation_note: z.string().trim().max(240).nullable().optional().transform((v) => v || null),
});

export const StepIngredientRefSchema = z.object({
  ingredient_id: z.string().min(1),
  fraction: z.number().min(0.05).max(1).default(1),
});

export const StepInputSchema = z.object({
  id: z.string().optional(),
  step_number: z.number().int().min(1),
  title: z.string().trim().max(160).nullable().optional().transform((v) => v || null),
  instruction: z.string().trim().min(1, "Schritt benötigt eine Anleitung"),
  tm_settings: ThermomixSettingsSchema.optional().transform((v) => v ?? null),
  timer_seconds: z.number().int().min(0).nullable().optional().transform((v) => v ?? null),
  ingredient_refs: z.array(StepIngredientRefSchema).default([]),
});

export const RecipeFormSchema = z.object({
  title: z.string().trim().min(1, "Titel erforderlich").max(200),
  description: z.string().trim().max(1200).nullable().optional().transform((v) => v || null),
  image_url: z.string().trim().max(2000000).nullable().optional().transform((v) => v || null),
  source_url: z.string().trim().max(1000).nullable().optional().transform((v) => v || null),
  source_name: z.string().trim().max(120).nullable().optional().transform((v) => v || null),
  base_servings: z.number().int().min(1).max(40).default(4),
  prep_time_min: z.number().int().min(0).max(1440).nullable().optional().transform((v) => v ?? null),
  total_time_min: z.number().int().min(0).max(2880).nullable().optional().transform((v) => v ?? null),
  is_thermomix: z.boolean().default(false),
  category: z.string().trim().min(1).max(80).default("Hauptgericht"),
  tags: z.array(z.string().trim().min(1).max(50)).default([]),
  notes: z.string().trim().max(4000).nullable().optional().transform((v) => v || null),
  is_favorite: z.boolean().default(false),
  is_kid_friendly: z.boolean().default(false),
  ingredients: z.array(IngredientInputSchema).default([]),
  steps: z.array(StepInputSchema).default([]),
});

export const PatchRecipeMetaSchema = z.object({
  notes: z.string().trim().max(4000).nullable().optional(),
  is_favorite: z.boolean().optional(),
  is_kid_friendly: z.boolean().optional(),
});
