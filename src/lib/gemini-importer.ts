import crypto from "node:crypto";
import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { getGeminiModel } from "@/lib/env";
import { normalizeGermanIngredientName } from "@/lib/familyos-sync";
import { RECIPE_CATEGORIES, type RecipeFormInput } from "@/types/cookbook";

const ImportedRecipeRawSchema = z.object({
  title: z.string().min(1),
  description: z.string().nullable().optional(),
  source_name: z.string().nullable().optional(),
  base_servings: z.number().int().min(1).max(40).default(4),
  prep_time_min: z.number().int().min(0).nullable().optional(),
  total_time_min: z.number().int().min(0).nullable().optional(),
  is_thermomix: z.boolean().default(false),
  category: z.string().default("Hauptgericht"),
  tags: z.array(z.string()).default([]),
  ingredients: z.array(
    z.object({
      temp_id: z.string().min(1),
      group_name: z.string().nullable().optional(),
      name: z.string().min(1),
      normalized_name: z.string().min(1),
      amount: z.number().nullable(),
      unit: z.string().nullable().optional(),
      scaling_type: z
        .enum(["linear", "discrete", "spice", "fixed", "to_taste"])
        .default("linear"),
      min_amount: z.number().nullable().optional(),
      preparation_note: z.string().nullable().optional(),
    })
  ),
  steps: z.array(
    z.object({
      step_number: z.number().int().min(1),
      title: z.string().nullable().optional(),
      instruction: z.string().min(1),
      tm_settings: z
        .object({
          time_sec: z.number().int().min(0).nullable().optional(),
          temp: z.string().nullable().optional(),
          speed: z.string().nullable().optional(),
          reverse: z.boolean().optional(),
          mode: z.string().nullable().optional(),
        })
        .nullable()
        .optional(),
      timer_seconds: z.number().int().min(0).nullable().optional(),
      ingredient_refs: z
        .array(
          z.object({
            ingredient_temp_id: z.string().min(1),
            fraction: z.number().min(0.05).max(1).default(1),
          })
        )
        .default([]),
    })
  ),
});

const RECIPE_IMPORT_JSON_SCHEMA = {
  type: "object",
  properties: {
    title: { type: "string", description: "Titel des Rezepts auf Deutsch" },
    description: {
      type: ["string", "null"],
      description: "Kurze, einladende 1-2-Satz-Beschreibung auf Deutsch",
    },
    source_name: {
      type: ["string", "null"],
      description: "Quelle z. B. Cookidoo, Zaubertopf, Rezeptwelt oder Buchtitel",
    },
    base_servings: {
      type: "integer",
      description: "Standard-Portionsanzahl (z. B. 4)",
    },
    prep_time_min: {
      type: ["integer", "null"],
      description: "Aktive Arbeitszeit in Minuten",
    },
    total_time_min: {
      type: ["integer", "null"],
      description: "Gesamtzeit inklusive Back-/Garzeit in Minuten",
    },
    is_thermomix: {
      type: "boolean",
      description: "true, wenn das Rezept Thermomix-Schritte enthält",
    },
    category: {
      type: "string",
      enum: [...RECIPE_CATEGORIES],
      description: "Passende Hauptkategorie",
    },
    tags: {
      type: "array",
      items: { type: "string" },
      description: "Kurze deutsche Tags wie Schnell <30 Min., Ofen, Vegetarisch, One-Pot",
    },
    ingredients: {
      type: "array",
      items: {
        type: "object",
        properties: {
          temp_id: { type: "string", description: "Eindeutige temporäre ID wie ing_1, ing_2" },
          group_name: {
            type: ["string", "null"],
            description: "Optionale Gruppe wie Für die Soße, Zum Überbacken",
          },
          name: { type: "string", description: "Deutscher Zutatennamen ohne Menge" },
          normalized_name: {
            type: "string",
            description: "Kleingeschriebener Singular-Basisname (z. B. kartoffel, ei, käse)",
          },
          amount: {
            type: ["number", "null"],
            description: "Numerische Menge oder null bei nach Geschmack",
          },
          unit: {
            type: ["string", "null"],
            description:
              "Normierte Einheit: g, kg, ml, l, Stück, EL, TL, Prise, Bund, Dose, Packung, Zehe, Scheibe oder leerer String",
          },
          scaling_type: {
            type: "string",
            enum: ["linear", "discrete", "spice", "fixed", "to_taste"],
            description:
              "linear für Gewichte/Volumen; discrete für Eier/Zwiebeln/Dosen; spice für Gewürze/Kräuter/Knoblauch/Öl/Prisen; fixed für Backblech/Form; to_taste für nach Geschmack",
          },
          min_amount: {
            type: ["number", "null"],
            description: "Untergrenze beim Runterrechnen (z. B. 1 bei Ei oder Prise)",
          },
          preparation_note: {
            type: ["string", "null"],
            description: "Vorbereitungshinweis z. B. geschält und gewürfelt",
          },
        },
        required: [
          "temp_id",
          "name",
          "normalized_name",
          "amount",
          "unit",
          "scaling_type",
        ],
      },
    },
    steps: {
      type: "array",
      items: {
        type: "object",
        properties: {
          step_number: { type: "integer" },
          title: {
            type: ["string", "null"],
            description: "Kurzer Schritttitel z. B. Zerkleinern, Andünsten, Überbacken",
          },
          instruction: {
            type: "string",
            description: "Klar formulierte deutsche Schrittanleitung",
          },
          tm_settings: {
            type: ["object", "null"],
            properties: {
              time_sec: { type: ["integer", "null"] },
              temp: { type: ["string", "null"] },
              speed: { type: ["string", "null"] },
              reverse: { type: "boolean" },
              mode: { type: ["string", "null"] },
            },
          },
          timer_seconds: {
            type: ["integer", "null"],
            description: "Dauer in Sekunden für klickbaren Timer (TM-Laufzeit oder Back-/Kochzeit)",
          },
          ingredient_refs: {
            type: "array",
            items: {
              type: "object",
              properties: {
                ingredient_temp_id: { type: "string" },
                fraction: {
                  type: "number",
                  description: "Anteil dieser Zutat in diesem Schritt (normalerweise 1, bei Aufteilung z. B. 0.5)",
                },
              },
              required: ["ingredient_temp_id", "fraction"],
            },
          },
        },
        required: ["step_number", "instruction", "ingredient_refs"],
      },
    },
  },
  required: [
    "title",
    "base_servings",
    "is_thermomix",
    "category",
    "tags",
    "ingredients",
    "steps",
  ],
};

const SYSTEM_INSTRUCTION = `Du bist ein präziser kulinarischer Redakteur für ein privates deutsches Familien-Kochbuch (mit Thermomix TM5/TM6/TM7 und normalen Herd-/Ofengerichten).
Deine Aufgabe ist es, beliebige Rezeptquellen (Webseiten, kopierte Cookidoo-/PDF-Texte oder abfotografierte Kochbuchseiten) verlustfrei in unser einheitliches, sauberes deutsches JSON-Format zu überführen.

Regeln:
1. Sprache: Immer klares, einladendes Deutsch. Übersetze fremdsprachige Rezepte vollständig ins Deutsche und rechne ggf. US-Einheiten sinnvoll um.
2. Zutaten zerlegen:
   - Trenne Menge (amount), normierte Einheit (unit), Zutatennamen (name), Basisname im Singular kleingeschrieben (normalized_name) und Vorbereitungshinweis (preparation_note).
   - Wähle für JEDE Zutat den richtigen scaling_type:
     * "linear": Gewichte (g, kg) und Volumen (ml, l) sowie größere Mehl-/Zuckermengen.
     * "discrete": Zählbare Stücke wie Eier, Zwiebeln, Paprika, Dosen, Packungen, Äpfel. Setze min_amount: 1 bei Eiern/Dosen.
     * "spice": Gewürze, Kräuter, Knoblauchzehen, Brühpulver, Öl zum Anbraten, Prisen, Backpulver, Zimt (dürfen beim Runterrechnen nie auf 0 fallen -> min_amount 0.5 oder 1).
     * "fixed": Formen, Backbleche, Einfett-Fett ohne feste Menge.
     * "to_taste": "nach Geschmack", "etwas Salz & Pfeffer" -> amount = null.
3. Thermomix-Logik:
   - Erkenne alle Thermomix-Parameter in Text oder Bildsymbolen (z. B. "5 Min. / 100 °C / Linkslauf / Stufe 1", Varoma-Symbol, Ähre/Teigstufe, Sanftrührstufe 🥄, Turbo).
   - Trage sie exakt in tm_settings ein (time_sec in Sekunden, temp z. B. "100 °C" oder "Varoma", speed z. B. "1", "Sanftrührstufe", "Teigstufe", reverse: true bei Linkslauf) UND formuliere einen verständlichen, vollständigen Schritt-Text in instruction.
4. Schritt-Zutaten-Verknüpfung (ingredient_refs):
   - Verknüpfe in JEDEM Schritt über ingredient_temp_id genau die Zutaten, die in diesem Schritt verarbeitet werden!
   - Wenn eine Zutat auf mehrere Schritte aufgeteilt wird (z. B. die Hälfte des Käses in die Soße, die andere Hälfte zum Überbacken), nutze fraction (z. B. 0.5).
5. Timer:
   - Extrahiere für jeden Schritt mit TM-Laufzeit oder Back-/Kochzeit die Zeit in Sekunden als timer_seconds.`;

function mapParsedRecipeToFormInput(
  rawJson: unknown,
  overrides: {
    sourceUrl?: string | null;
    sourceName?: string | null;
    imageUrl?: string | null;
  }
): RecipeFormInput {
  const parsed = ImportedRecipeRawSchema.parse(rawJson);
  const tempToUuid = new Map<string, string>();

  const ingredients = parsed.ingredients.map((ing, index) => {
    const uuid = crypto.randomUUID();
    tempToUuid.set(ing.temp_id, uuid);
    return {
      id: uuid,
      sort_order: index + 1,
      group_name: ing.group_name ?? null,
      name: ing.name.trim(),
      normalized_name: normalizeGermanIngredientName(
        ing.normalized_name || ing.name
      ),
      amount: ing.scaling_type === "to_taste" ? null : ing.amount,
      unit: ing.unit?.trim() ?? "",
      scaling_type: ing.scaling_type,
      min_amount: ing.min_amount ?? null,
      preparation_note: ing.preparation_note ?? null,
    };
  });

  const validCategory = RECIPE_CATEGORIES.includes(
    parsed.category as (typeof RECIPE_CATEGORIES)[number]
  )
    ? parsed.category
    : "Hauptgericht";

  const steps = parsed.steps.map((step, index) => ({
    id: crypto.randomUUID(),
    step_number: step.step_number || index + 1,
    title: step.title ?? null,
    instruction: step.instruction.trim(),
    tm_settings: step.tm_settings
      ? {
          time_sec: step.tm_settings.time_sec ?? null,
          temp: step.tm_settings.temp ?? null,
          speed: step.tm_settings.speed ?? null,
          reverse: Boolean(step.tm_settings.reverse),
          mode: step.tm_settings.mode ?? null,
        }
      : null,
    timer_seconds:
      step.timer_seconds ?? step.tm_settings?.time_sec ?? null,
    ingredient_refs: (step.ingredient_refs ?? [])
      .map((ref) => {
        const mappedId = tempToUuid.get(ref.ingredient_temp_id);
        if (!mappedId) return null;
        return {
          ingredient_id: mappedId,
          fraction: ref.fraction || 1,
        };
      })
      .filter((item): item is { ingredient_id: string; fraction: number } => item !== null),
  }));

  return {
    title: parsed.title.trim(),
    description: parsed.description ?? null,
    image_url: overrides.imageUrl ?? null,
    source_url: overrides.sourceUrl ?? null,
    source_name: overrides.sourceName ?? parsed.source_name ?? null,
    base_servings: parsed.base_servings || 4,
    prep_time_min: parsed.prep_time_min ?? null,
    total_time_min: parsed.total_time_min ?? null,
    is_thermomix: parsed.is_thermomix,
    category: validCategory,
    tags: parsed.tags,
    notes: null,
    is_favorite: false,
    is_kid_friendly: false,
    ingredients,
    steps,
  };
}

function getThinkingLevelForModel(model: string): "minimal" | "low" {
  const normalized = model.trim().toLowerCase();
  if (
    normalized.startsWith("gemini-3.6-flash") ||
    normalized.startsWith("gemini-3.5-flash-lite") ||
    normalized.startsWith("gemini-3.1-flash-lite") ||
    normalized.startsWith("gemini-3-flash-preview")
  ) {
    return "minimal";
  }
  return "low";
}

function getImportModelCandidates(): string[] {
  const raw = [getGeminiModel(), "gemini-3.6-flash", "gemini-3.5-flash-lite"];
  return Array.from(new Set(raw.map((m) => m.trim()).filter(Boolean)));
}

function isRetryableModelFailure(err: unknown): boolean {
  const message =
    err instanceof Error ? err.message.toLowerCase() : String(err).toLowerCase();
  return (
    message.includes("503") ||
    message.includes("429") ||
    message.includes("500") ||
    message.includes("404") ||
    message.includes("timeout") ||
    message.includes("timed out") ||
    message.includes("unavailable") ||
    message.includes("high demand") ||
    message.includes("overloaded") ||
    message.includes("aborted") ||
    message.includes("continuation") ||
    message.includes("fetch failed")
  );
}

type InteractionInputBlock =
  | string
  | Array<
      | { type: "image"; mime_type: string; data: string }
      | { type: "text"; text: string }
    >;

async function createStructuredInteraction(
  apiKey: string,
  input: InteractionInputBlock
): Promise<string> {
  const ai = new GoogleGenAI({
    apiKey,
    httpOptions: {
      retryOptions: { attempts: 1 },
    },
  });
  const candidates = getImportModelCandidates();
  let lastError: unknown;

  for (let i = 0; i < candidates.length; i += 1) {
    const model = candidates[i];
    const timeoutMs = i === 0 ? 20000 : 15000;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    let raceTimer: ReturnType<typeof setTimeout> | undefined;

    try {
      const interaction = await Promise.race([
        ai.interactions.create(
          {
            model,
            system_instruction: SYSTEM_INSTRUCTION,
            input,
            store: false,
            generation_config: {
              thinking_level: getThinkingLevelForModel(model),
            },
            response_format: {
              type: "text",
              mime_type: "application/json",
              schema: RECIPE_IMPORT_JSON_SCHEMA,
            },
          },
          {
            timeout: timeoutMs,
            maxRetries: 0,
            fetchOptions: { signal: controller.signal },
          }
        ),
        new Promise<never>((_resolve, reject) => {
          raceTimer = setTimeout(
            () => reject(new Error(`Zeitüberschreitung nach ${timeoutMs} ms (${model})`)),
            timeoutMs + 500
          );
        }),
      ]);

      const jsonText = interaction.output_text;
      if (jsonText && jsonText.trim().length > 0) {
        return jsonText;
      }
      lastError = new Error(`Leere Antwort von ${model}.`);
    } catch (err) {
      lastError = err;
      if (!isRetryableModelFailure(err) && i === candidates.length - 1) {
        throw err;
      }
    } finally {
      clearTimeout(timer);
      if (raceTimer) clearTimeout(raceTimer);
    }
  }

  throw lastError instanceof Error
    ? lastError
    : new Error("KI-Extraktion fehlgeschlagen.");
}

export async function extractRecipeWithGeminiText(options: {
  rawText: string;
  sourceUrl?: string | null;
  sourceName?: string | null;
  imageUrl?: string | null;
}): Promise<RecipeFormInput> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY ist nicht konfiguriert.");
  }

  const jsonText = await createStructuredInteraction(
    apiKey,
    `Bitte extrahiere und strukturiere das folgende Rezept vollständig:\n\n${options.rawText}`
  );

  const rawJson = JSON.parse(jsonText);
  return mapParsedRecipeToFormInput(rawJson, {
    sourceUrl: options.sourceUrl,
    sourceName: options.sourceName,
    imageUrl: options.imageUrl,
  });
}

export async function extractRecipeWithGeminiImages(options: {
  images: Array<{ base64: string; mimeType: string }>;
  hintText?: string;
  imageUrl?: string | null;
}): Promise<RecipeFormInput> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error("GEMINI_API_KEY ist nicht konfiguriert.");
  }

  const contentBlocks: Array<
    | { type: "image"; mime_type: string; data: string }
    | { type: "text"; text: string }
  > = options.images.map((img) => ({
    type: "image" as const,
    mime_type: img.mimeType,
    data: img.base64,
  }));

  contentBlocks.push({
    type: "text",
    text: options.hintText?.trim()
      ? `Lies alle hochgeladenen Rezeptseiten bzw. Screenshots vollständig aus. Zusätzlicher Hinweis: ${options.hintText.trim()}`
      : "Lies alle hochgeladenen Rezeptseiten bzw. Screenshots vollständig aus (inkl. Zutaten, Mengen, Schritten und eventuellen Thermomix-Symbolen) und bringe sie in das einheitliche Rezept-JSON.",
  });

  const jsonText = await createStructuredInteraction(apiKey, contentBlocks);

  const rawJson = JSON.parse(jsonText);
  return mapParsedRecipeToFormInput(rawJson, {
    imageUrl: options.imageUrl,
    sourceName: "Foto-Import",
  });
}
