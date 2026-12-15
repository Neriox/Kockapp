import crypto from "node:crypto";
import { normalizeGermanIngredientName } from "@/lib/familyos-sync";
import type {
  IngredientInput,
  RecipeFormInput,
  ScalingType,
  StepInput,
  ThermomixSettings,
} from "@/types/cookbook";

const SPICE_HINTS =
  /\b(salz|pfeffer|muskat|zimt|oregano|basilikum|petersilie|paprikapulver|curry|kurkuma|knoblauch|kräuter|prise|backpulver|vanille|olivenöl|öl|butter|brühe|brühpulver|essig|senf)\b/i;
const DISCRETE_HINTS =
  /\b(ei|eier|zwiebel|zwiebeln|apfel|äpfel|möhre|möhren|karotte|karotten|paprika|tomate|tomaten|zitrone|zitronen|dose|packung|päckchen|becher|avocado|brötchen|semmel)\b/i;
const FIXED_HINTS = /\b(auflaufform|springform|backblech|backform|kastenform|form)\b/i;

function guessScalingType(name: string, unit: string, amount: number | null): ScalingType {
  if (amount === null || /nach geschmack|etwas/i.test(name)) {
    return "to_taste";
  }
  if (FIXED_HINTS.test(name)) {
    return "fixed";
  }
  const u = unit.toLowerCase();
  if (u === "prise" || u === "zehe" || u === "bund" || SPICE_HINTS.test(name)) {
    return "spice";
  }
  if (
    u === "dose" ||
    u === "packung" ||
    u === "becher" ||
    u === "stück" ||
    (u === "" && DISCRETE_HINTS.test(name)) ||
    DISCRETE_HINTS.test(name)
  ) {
    return "discrete";
  }
  return "linear";
}

export function parseIngredientLine(line: string, sortOrder: number): IngredientInput {
  const cleaned = line
    .replace(/^[-•*▪]\s*/, "")
    .replace(/\s+/g, " ")
    .trim();

  if (/nach geschmack/i.test(cleaned)) {
    const nameOnly = cleaned.replace(/,?\s*nach geschmack/i, "").trim() || cleaned;
    return {
      id: crypto.randomUUID(),
      sort_order: sortOrder,
      group_name: null,
      name: nameOnly,
      normalized_name: normalizeGermanIngredientName(nameOnly) || nameOnly.toLowerCase(),
      amount: null,
      unit: "",
      scaling_type: "to_taste",
      min_amount: null,
      preparation_note: "nach Geschmack",
    };
  }

  const match = cleaned.match(
    /^(\d+(?:[.,]\d+)?|[¼½¾])\s*(g|kg|ml|l|EL|TL|Prise|Prisen|Bund|Dose|Dosen|Packung|Päckchen|Becher|Zehe|Zehen|Scheibe|Scheiben|Stück|Stk\.?)?\s+(.+)$/i
  );

  if (!match) {
    let rawName = cleaned;
    let preparationNote: string | null = null;
    const commaMatch = cleaned.match(
      /^([^,]+),\s*((?:zum|zur|in|nach|frisch|fein|grob|gewürfelt|gehackt|geschnitten|gerieben|geschält|etwas|ca\.|optional).*)$/i
    );
    if (commaMatch) {
      rawName = commaMatch[1].trim();
      preparationNote = commaMatch[2].trim();
    }
    return {
      id: crypto.randomUUID(),
      sort_order: sortOrder,
      group_name: null,
      name: rawName,
      normalized_name: normalizeGermanIngredientName(rawName) || rawName.toLowerCase(),
      amount: null,
      unit: "",
      scaling_type: FIXED_HINTS.test(rawName) ? "fixed" : "to_taste",
      min_amount: null,
      preparation_note: preparationNote,
    };
  }

  const numToken = match[1];
  const amount =
    numToken === "¼"
      ? 0.25
      : numToken === "½"
        ? 0.5
        : numToken === "¾"
          ? 0.75
          : Number(numToken.replace(",", "."));

  let unit = (match[2] ?? "").trim();
  if (/^prisen?$/i.test(unit)) unit = "Prise";
  else if (/^dosen?$/i.test(unit)) unit = "Dose";
  else if (/^zehen?$/i.test(unit)) unit = "Zehe";
  else if (/^scheiben?$/i.test(unit)) unit = "Scheibe";
  else if (/^(stück|stk\.?)$/i.test(unit)) unit = "Stück";
  else if (/^el$/i.test(unit)) unit = "EL";
  else if (/^tl$/i.test(unit)) unit = "TL";
  else if (/^päckchen$/i.test(unit)) unit = "Packung";

  let rawName = match[3].trim();
  let preparationNote: string | null = null;
  const commaIdx = rawName.indexOf(",");
  if (commaIdx > 0) {
    preparationNote = rawName.slice(commaIdx + 1).trim() || null;
    rawName = rawName.slice(0, commaIdx).trim();
  }

  const scalingType = guessScalingType(rawName, unit, amount);
  if (!unit && scalingType === "discrete") {
    unit = "Stück";
  }

  const minAmount =
    scalingType === "discrete"
      ? /\b(ei|eier)\b/i.test(rawName) || unit === "Dose" || unit === "Packung"
        ? 1
        : 0.5
      : scalingType === "spice"
        ? unit === "Prise"
          ? 1
          : 0.5
        : null;

  return {
    id: crypto.randomUUID(),
    sort_order: sortOrder,
    group_name: null,
    name: rawName,
    normalized_name: normalizeGermanIngredientName(rawName) || rawName.toLowerCase(),
    amount: Number.isFinite(amount) ? amount : null,
    unit,
    scaling_type: scalingType,
    min_amount: minAmount,
    preparation_note: preparationNote,
  };
}

export function extractThermomixFromText(text: string): {
  tm: ThermomixSettings | null;
  timerSeconds: number | null;
} {
  let timeSec: number | null = null;
  const minMatch = text.match(/(\d+)\s*(?:Min\.?|Minuten?)\b/i);
  const secMatch = text.match(/(\d+)\s*(?:Sek\.?|Sekunden?)\b/i);
  if (minMatch) timeSec = Number(minMatch[1]) * 60;
  if (secMatch) timeSec = (timeSec ?? 0) + Number(secMatch[1]);

  const tempMatch = text.match(/\b(Varoma|\d{2,3}\s*°C)\b/i);
  const speedMatch = text.match(
    /(?:Stufe\s*([0-9]+(?:[.,]5)?(?:\s*[-–]\s*[0-9]+(?:[.,]5)?)?)|Sanftrührstufe|Teigstufe|Turbo)/i
  );
  const reverse = /linkslauf|↺|🥄/i.test(text);

  let speed: string | null = null;
  let mode: string | null = null;
  if (speedMatch) {
    if (/sanftrührstufe/i.test(speedMatch[0])) {
      speed = "Sanftrührstufe";
    } else if (/teigstufe/i.test(speedMatch[0])) {
      speed = "Teigstufe";
      mode = "Teigmodus";
    } else if (/turbo/i.test(speedMatch[0])) {
      speed = "Turbo";
    } else if (speedMatch[1]) {
      speed = speedMatch[1].replace(/\s*[-–]\s*/g, "-").replace(/,/g, ".");
    }
  }

  const hasTmSignal = Boolean(
    tempMatch || speedMatch || reverse || /mixtopf|varoma|gareinsatz|rühraufsatz/i.test(text)
  );

  if (!hasTmSignal) {
    return {
      tm: null,
      timerSeconds: timeSec,
    };
  }

  return {
    tm: {
      time_sec: timeSec,
      temp: tempMatch ? tempMatch[1].replace(/\s*°C/i, " °C") : null,
      speed,
      reverse,
      mode,
    },
    timerSeconds: timeSec,
  };
}

function linkStepIngredients(instruction: string, ingredients: IngredientInput[]) {
  const lower = instruction.toLowerCase();
  return ingredients
    .filter((ing) => {
      const base = ing.normalized_name.toLowerCase();
      const firstWord = ing.name.toLowerCase().split(/[\s(,]/)[0];
      return (
        (base.length >= 2 && lower.includes(base)) ||
        (firstWord.length >= 3 && lower.includes(firstWord))
      );
    })
    .map((ing) => ({
      ingredient_id: ing.id!,
      fraction: 1,
    }));
}

export function parsePlainTextRecipeFallback(options: {
  text: string;
  sourceUrl?: string | null;
  sourceName?: string | null;
  imageUrl?: string | null;
}): RecipeFormInput {
  const lines = options.text
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  let title = "Importiertes Rezept";
  let baseServings = 4;
  const ingredientLines: string[] = [];
  const stepLines: string[] = [];

  let section: "header" | "ingredients" | "steps" = "header";

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i];

    const servingsMatch = line.match(/(?:für|ergibt|portionen:?)\s*(\d+)\s*(?:personen|portionen)?/i);
    if (servingsMatch && i < 6) {
      baseServings = Math.min(40, Math.max(1, Number(servingsMatch[1])));
    }

    if (/^(zutaten|das brauchst du)\b/i.test(line)) {
      section = "ingredients";
      continue;
    }
    if (/^(zubereitung|anleitung|schritte)\b/i.test(line)) {
      section = "steps";
      continue;
    }

    if (section === "header" && i === 0 && !/^\d+\s*(g|kg|ml|l|el|tl)/i.test(line)) {
      title = line.replace(/^#+\s*/, "");
      continue;
    }

    if (section === "ingredients") {
      ingredientLines.push(line);
    } else if (section === "steps") {
      stepLines.push(line.replace(/^\d+[.)]\s*/, ""));
    } else {
      // Heuristik, falls keine Überschriften vorhanden sind
      if (/^[-•*]?\s*(\d+|[¼½¾])\s*(g|kg|ml|l|EL|TL|Prise|Dose|Stück|Bund|Zehe)\b/i.test(line)) {
        ingredientLines.push(line);
      } else if (line.length > 25) {
        stepLines.push(line.replace(/^\d+[.)]\s*/, ""));
      }
    }
  }

  const ingredients = ingredientLines.map((line, idx) =>
    parseIngredientLine(line, idx + 1)
  );

  const isThermomix = /thermomix|mixtopf|varoma|linkslauf|sanftrührstufe|teigstufe|stufe\s*\d/i.test(
    options.text
  );

  const steps: StepInput[] = (stepLines.length > 0 ? stepLines : ["Alle Zutaten gemäß Anleitung zubereiten."]).map(
    (instruction, idx) => {
      const { tm, timerSeconds } = extractThermomixFromText(instruction);
      return {
        id: crypto.randomUUID(),
        step_number: idx + 1,
        title: null,
        instruction,
        tm_settings: tm,
        timer_seconds: timerSeconds,
        ingredient_refs: linkStepIngredients(instruction, ingredients),
      };
    }
  );

  const tags: string[] = [];
  if (isThermomix) tags.push("Thermomix");
  if (/ofen|backofen|überbacken/i.test(options.text)) tags.push("Ofen");

  return {
    title,
    description: null,
    image_url: options.imageUrl ?? null,
    source_url: options.sourceUrl ?? null,
    source_name:
      options.sourceName ||
      (options.sourceUrl?.includes("cookidoo") ? "Cookidoo" : "Text-Import"),
    base_servings: baseServings,
    prep_time_min: null,
    total_time_min: null,
    is_thermomix: isThermomix,
    category: inferRecipeCategory(title, options.text),
    tags,
    notes: null,
    is_favorite: false,
    is_kid_friendly: false,
    ingredients,
    steps,
  };
}

export function inferRecipeCategory(title: string, text = ""): string {
  const haystack = `${title} ${text}`;
  if (/suppe|eintopf|brühe|potage|chowder/i.test(haystack)) return "Suppe & Eintopf";
  if (/auflauf|gratin|überbacken|lasagne/i.test(haystack)) return "Auflauf";
  if (/pasta|spaghetti|nudeln|penne|tagliatelle|gnocchi|risotto/i.test(haystack)) return "Pasta";
  if (/kuchen|torte|muffin|waffel|keks|plätzchen|dessert|pudding|brownie/i.test(haystack)) {
    return "Backen & Süßes";
  }
  if (/salat|bowl/i.test(haystack)) return "Salat & Bowl";
  if (/dip|aufstrich|pesto|soße|sauce|snack|brötchen|brot/i.test(haystack)) return "Snack & Dip";
  if (/frühstück|porridge|müsli|pancake|pfannkuchen/i.test(haystack)) return "Frühstück";
  return "Hauptgericht";
}

export function parseIsoDurationMinutes(raw: unknown): number | null {
  if (typeof raw === "number" && Number.isFinite(raw) && raw >= 0) {
    return Math.round(raw);
  }
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed) return null;

  const isoMatch = trimmed.match(/^P(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/i);
  if (isoMatch && (isoMatch[1] || isoMatch[2] || isoMatch[3] || isoMatch[4])) {
    const days = Number(isoMatch[1] || 0);
    const hours = Number(isoMatch[2] || 0);
    const mins = Number(isoMatch[3] || 0);
    const secs = Number(isoMatch[4] || 0);
    return days * 24 * 60 + hours * 60 + mins + Math.round(secs / 60);
  }

  let total = 0;
  let matched = false;
  const hMatch = trimmed.match(/(\d+)\s*(?:std\.?|stunden?|h)\b/i);
  const mMatch = trimmed.match(/(\d+)\s*(?:min\.?|minuten?|m)\b/i);
  if (hMatch) {
    total += Number(hMatch[1]) * 60;
    matched = true;
  }
  if (mMatch) {
    total += Number(mMatch[1]);
    matched = true;
  }
  return matched ? total : null;
}

export function parseJsonLdRecipeFallback(
  jsonLd: Record<string, unknown>,
  sourceUrl: string,
  imageUrl: string | null
): RecipeFormInput {
  const name = typeof jsonLd.name === "string" ? jsonLd.name : "Importiertes Rezept";
  const description = typeof jsonLd.description === "string" ? jsonLd.description : null;
  const yieldRaw = jsonLd.recipeYield;
  let baseServings = 4;
  if (typeof yieldRaw === "number") {
    baseServings = yieldRaw;
  } else if (typeof yieldRaw === "string") {
    const m = yieldRaw.match(/\d+/);
    if (m) baseServings = Math.max(1, Number(m[0]));
  } else if (Array.isArray(yieldRaw) && typeof yieldRaw[0] === "string") {
    const m = yieldRaw[0].match(/\d+/);
    if (m) baseServings = Math.max(1, Number(m[0]));
  }

  const rawIngredients = Array.isArray(jsonLd.recipeIngredient)
    ? jsonLd.recipeIngredient.filter((v): v is string => typeof v === "string")
    : [];

  const ingredients = rawIngredients.map((line, idx) =>
    parseIngredientLine(line, idx + 1)
  );

  const rawInstructions = jsonLd.recipeInstructions;
  const stepTexts: string[] = [];
  if (typeof rawInstructions === "string") {
    stepTexts.push(
      ...rawInstructions
        .split(/\n+/)
        .map((s) => s.trim())
        .filter(Boolean)
    );
  } else if (Array.isArray(rawInstructions)) {
    for (const item of rawInstructions) {
      if (typeof item === "string") {
        stepTexts.push(item.trim());
      } else if (item && typeof item === "object") {
        const obj = item as Record<string, unknown>;
        if (typeof obj.text === "string") {
          stepTexts.push(obj.text.trim());
        } else if (Array.isArray(obj.itemListElement)) {
          for (const sub of obj.itemListElement) {
            if (sub && typeof sub === "object" && typeof (sub as Record<string, unknown>).text === "string") {
              stepTexts.push(String((sub as Record<string, unknown>).text).trim());
            }
          }
        }
      }
    }
  }

  const fullText = `${name} ${stepTexts.join(" ")}`;
  const isThermomix = /thermomix|mixtopf|varoma|linkslauf|sanftrührstufe|stufe\s*\d/i.test(
    fullText
  );

  const steps: StepInput[] = (stepTexts.length > 0 ? stepTexts : ["Gemäß Anleitung zubereiten."]).map(
    (instruction, idx) => {
      const { tm, timerSeconds } = extractThermomixFromText(instruction);
      return {
        id: crypto.randomUUID(),
        step_number: idx + 1,
        title: null,
        instruction,
        tm_settings: tm,
        timer_seconds: timerSeconds,
        ingredient_refs: linkStepIngredients(instruction, ingredients),
      };
    }
  );

  const hostname = new URL(sourceUrl).hostname.replace(/^www\./, "");
  const prepTimeMin = parseIsoDurationMinutes(jsonLd.prepTime);
  const totalTimeMin = parseIsoDurationMinutes(jsonLd.totalTime) ?? prepTimeMin;

  return {
    title: name,
    description,
    image_url: imageUrl,
    source_url: sourceUrl,
    source_name: hostname,
    base_servings: baseServings,
    prep_time_min: prepTimeMin,
    total_time_min: totalTimeMin,
    is_thermomix: isThermomix,
    category: inferRecipeCategory(name, fullText),
    tags: isThermomix ? ["Thermomix"] : [],
    notes: null,
    is_favorite: false,
    is_kid_friendly: false,
    ingredients,
    steps,
  };
}
