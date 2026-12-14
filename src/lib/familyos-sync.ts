import type { SupabaseClient } from "@supabase/supabase-js";
import {
  familyOsConfig,
  type FamilyOsShoppingCategory,
} from "@/lib/familyos-config";
import { formatGermanNumber, formatKitchenFraction } from "@/lib/scaling";
import type { FamilyOsOpenItem } from "@/types/cookbook";

export interface ShoppingTransferItem {
  name: string;
  normalizedName?: string;
  amount: number | null;
  unit: string;
  shoppingCategory?: FamilyOsShoppingCategory | null;
}

export interface ParsedShoppingItem {
  amount: number | null;
  unit: string;
  name: string;
  normalizedName: string;
  isCompound: boolean;
  rawTitle: string;
}

export interface PlannedUpdate {
  id: string;
  previousTitle: string;
  newTitle: string;
  shoppingCategory?: FamilyOsShoppingCategory;
  notes?: string | null;
}

export interface PlannedInsert {
  title: string;
  shoppingCategory: FamilyOsShoppingCategory;
  notes: string | null;
}

export interface SyncPlan {
  updates: PlannedUpdate[];
  inserts: PlannedInsert[];
  summary: {
    addedCount: number;
    updatedCount: number;
  };
}

const GERMAN_SINGULAR_MAP: Record<string, string> = {
  kartoffeln: "kartoffel",
  kartoffel: "kartoffel",
  drillinge: "kartoffel",
  zwiebeln: "zwiebel",
  zwiebel: "zwiebel",
  frühlingszwiebeln: "frühlingszwiebel",
  frühlingszwiebel: "frühlingszwiebel",
  tomaten: "tomate",
  tomate: "tomate",
  kirschtomaten: "kirschtomate",
  kirschtomate: "kirschtomate",
  cherrytomaten: "kirschtomate",
  eier: "ei",
  ei: "ei",
  möhren: "möhre",
  möhre: "möhre",
  karotten: "möhre",
  karotte: "möhre",
  äpfel: "apfel",
  apfel: "apfel",
  paprikas: "paprika",
  paprika: "paprika",
  gurken: "gurke",
  gurke: "gurke",
  zitronen: "zitrone",
  zitrone: "zitrone",
  zehen: "zehe",
  zehe: "zehe",
  knoblauchzehen: "knoblauch",
  knoblauchzehe: "knoblauch",
  knoblauch: "knoblauch",
  champignons: "champignon",
  champignon: "champignon",
  nudeln: "nudel",
  nudel: "nudel",
  spaghetti: "spaghetti",
  gnocchi: "gnocchi",
  brokkoli: "brokkoli",
  broccoli: "brokkoli",
  käse: "käse",
  sahne: "sahne",
  schlagsahne: "sahne",
  milch: "milch",
  butter: "butter",
  petersilie: "petersilie",
  basilikum: "basilikum",
  babyspinat: "babyspinat",
  spinat: "spinat",
  feta: "feta",
  hackfleisch: "hackfleisch",
  rinderhackfleisch: "rinderhackfleisch",
  gemüsebrühe: "gemüsebrühe",
  weizenmehl: "weizenmehl",
  mehl: "mehl",
  muskatnuss: "muskatnuss",
  muskat: "muskatnuss",
  olivenöl: "olivenöl",
  zucker: "zucker",
};

const KNOWN_UNITS = new Set([
  "g",
  "kg",
  "ml",
  "l",
  "stück",
  "stk",
  "stk.",
  "el",
  "tl",
  "prise",
  "prisen",
  "bund",
  "dose",
  "dosen",
  "packung",
  "packungen",
  "päckchen",
  "becher",
  "zehe",
  "zehen",
  "scheibe",
  "scheiben",
  "glas",
  "flasche",
]);

export function cleanIngredientDisplayName(raw: string): string {
  return raw
    .replace(/\([^)]*\)/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export function normalizeGermanIngredientName(raw: string): string {
  const cleaned = cleanIngredientDisplayName(raw)
    .toLowerCase()
    .replace(/[.,;:!?]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

  if (!cleaned) return "";
  if (GERMAN_SINGULAR_MAP[cleaned]) {
    return GERMAN_SINGULAR_MAP[cleaned];
  }

  // Mehrwort-Endung oder Einzelwort prüfen
  const words = cleaned.split(" ").filter(Boolean);
  const lastWord = words[words.length - 1];
  if (GERMAN_SINGULAR_MAP[lastWord]) {
    words[words.length - 1] = GERMAN_SINGULAR_MAP[lastWord];
    return words.join(" ");
  }

  // Einfache deutsche Plural-Endung behutsam reduzieren (z. B. -en/-n bei >4 Buchstaben)
  if (words.length === 1 && lastWord.length > 5) {
    if (lastWord.endsWith("en")) {
      return lastWord.slice(0, -1); // tomaten -> tomate, nudeln -> nudel? (nudel ends in n -> handles below)
    }
  }
  return cleaned;
}

function parseNumericToken(token: string): number | null {
  const trimmed = token.trim();
  if (!trimmed) return null;

  // Gemischte Brüche wie "1½", "2¼"
  const mixedMatch = trimmed.match(/^(\d+)?([¼½¾])$/);
  if (mixedMatch) {
    const whole = mixedMatch[1] ? Number(mixedMatch[1]) : 0;
    const frac =
      mixedMatch[2] === "¼" ? 0.25 : mixedMatch[2] === "½" ? 0.5 : 0.75;
    return whole + frac;
  }

  const normalized = trimmed.replace(",", ".");
  const num = Number(normalized);
  return Number.isFinite(num) ? num : null;
}

function canonicalUnit(rawUnit: string): string {
  const u = rawUnit.trim().toLowerCase();
  if (u === "g") return "g";
  if (u === "kg") return "kg";
  if (u === "ml") return "ml";
  if (u === "l") return "l";
  if (u === "el") return "EL";
  if (u === "tl") return "TL";
  if (u === "stück" || u === "stk" || u === "stk.") return "Stück";
  if (u === "prise" || u === "prisen") return "Prise";
  if (u === "bund") return "Bund";
  if (u === "dose" || u === "dosen") return "Dose";
  if (u === "packung" || u === "packungen" || u === "päckchen") return "Packung";
  if (u === "becher") return "Becher";
  if (u === "zehe" || u === "zehen") return "Zehe";
  if (u === "scheibe" || u === "scheiben") return "Scheibe";
  return rawUnit.trim();
}

export function parseShoppingItemTitle(title: string): ParsedShoppingItem {
  const trimmed = title.trim();

  // Zusammengesetzter Eintrag aus Fall B, z. B. "1 Bund + 20 g Petersilie"
  if (trimmed.includes(" + ")) {
    const parts = trimmed.split(" + ");
    const lastPartParsed = parseShoppingItemTitle(parts[parts.length - 1]);
    return {
      amount: null,
      unit: "",
      name: lastPartParsed.name || trimmed,
      normalizedName: lastPartParsed.normalizedName || normalizeGermanIngredientName(trimmed),
      isCompound: true,
      rawTitle: trimmed,
    };
  }

  // Führende Menge + optional Einheit + Name
  const match = trimmed.match(/^(\d+(?:[.,]\d+)?[¼½¾]?|[¼½¾])\s+(.*)$/);
  if (!match) {
    return {
      amount: null,
      unit: "",
      name: trimmed,
      normalizedName: normalizeGermanIngredientName(trimmed),
      isCompound: false,
      rawTitle: trimmed,
    };
  }

  const amount = parseNumericToken(match[1]);
  const rest = match[2].trim();
  const restTokens = rest.split(/\s+/);
  const firstWordLower = restTokens[0]?.toLowerCase() ?? "";

  if (KNOWN_UNITS.has(firstWordLower) && restTokens.length >= 2) {
    const unit = canonicalUnit(restTokens[0]);
    const name = restTokens.slice(1).join(" ");
    return {
      amount,
      unit,
      name,
      normalizedName: normalizeGermanIngredientName(name),
      isCompound: false,
      rawTitle: trimmed,
    };
  }

  // Kein Einheiten-Schlüsselwort (z. B. "2 Eier" -> Einheit "Stück")
  return {
    amount,
    unit: "Stück",
    name: rest,
    normalizedName: normalizeGermanIngredientName(rest),
    isCompound: false,
    rawTitle: trimmed,
  };
}

export function formatShoppingItemLabel(
  amount: number | null,
  unit: string,
  name: string
): string {
  const cleanName = cleanIngredientDisplayName(name) || name.trim();
  if (amount === null || amount <= 0) {
    return cleanName;
  }

  let outAmount = amount;
  let outUnit = canonicalUnit(unit);

  if (outUnit === "g" && outAmount >= 1000) {
    outAmount = Math.round((outAmount / 1000) * 100) / 100;
    outUnit = "kg";
  } else if (outUnit === "ml" && outAmount >= 1000) {
    outAmount = Math.round((outAmount / 1000) * 100) / 100;
    outUnit = "l";
  }

  const formattedAmount =
    outUnit === "g" || outUnit === "kg" || outUnit === "ml" || outUnit === "l"
      ? formatGermanNumber(outAmount)
      : formatKitchenFraction(outAmount);

  if (!outUnit || outUnit === "Stück") {
    return outUnit === "Stück"
      ? `${formattedAmount} ${cleanName}`
      : `${formattedAmount} ${cleanName}`;
  }
  return `${formattedAmount} ${outUnit} ${cleanName}`;
}

function tryMergeAmounts(
  aAmount: number | null,
  aUnit: string,
  bAmount: number | null,
  bUnit: string
): { compatible: true; amount: number | null; unit: string } | { compatible: false } {
  if (aAmount === null && bAmount === null) {
    return { compatible: true, amount: null, unit: "" };
  }
  if (aAmount === null || bAmount === null) {
    return { compatible: false };
  }

  const ua = canonicalUnit(aUnit).toLowerCase();
  const ub = canonicalUnit(bUnit).toLowerCase();

  // Gewicht: g <-> kg
  if ((ua === "g" || ua === "kg") && (ub === "g" || ub === "kg")) {
    const totalG =
      (ua === "kg" ? aAmount * 1000 : aAmount) +
      (ub === "kg" ? bAmount * 1000 : bAmount);
    if (totalG >= 1000) {
      return {
        compatible: true,
        amount: Math.round((totalG / 1000) * 100) / 100,
        unit: "kg",
      };
    }
    return { compatible: true, amount: Math.round(totalG * 100) / 100, unit: "g" };
  }

  // Volumen: ml <-> l
  if ((ua === "ml" || ua === "l") && (ub === "ml" || ub === "l")) {
    const totalMl =
      (ua === "l" ? aAmount * 1000 : aAmount) +
      (ub === "l" ? bAmount * 1000 : bAmount);
    if (totalMl >= 1000) {
      return {
        compatible: true,
        amount: Math.round((totalMl / 1000) * 100) / 100,
        unit: "l",
      };
    }
    return { compatible: true, amount: Math.round(totalMl * 100) / 100, unit: "ml" };
  }

  // Löffel: TL <-> EL (1 EL = 3 TL)
  if ((ua === "el" || ua === "tl") && (ub === "el" || ub === "tl")) {
    if (ua === ub) {
      return {
        compatible: true,
        amount: Math.round((aAmount + bAmount) * 4) / 4,
        unit: ua === "el" ? "EL" : "TL",
      };
    }
    const totalTl =
      (ua === "el" ? aAmount * 3 : aAmount) +
      (ub === "el" ? bAmount * 3 : bAmount);
    if (totalTl >= 3) {
      return {
        compatible: true,
        amount: Math.round((totalTl / 3) * 4) / 4,
        unit: "EL",
      };
    }
    return { compatible: true, amount: Math.round(totalTl * 4) / 4, unit: "TL" };
  }

  // Stück / einheitslos
  if ((ua === "" || ua === "stück") && (ub === "" || ub === "stück")) {
    return {
      compatible: true,
      amount: Math.round((aAmount + bAmount) * 4) / 4,
      unit: "Stück",
    };
  }

  // Gleiche Einheit (Bund, Dose, Prise, Zehe, Packung, Scheibe)
  if (ua === ub) {
    return {
      compatible: true,
      amount: Math.round((aAmount + bAmount) * 4) / 4,
      unit: canonicalUnit(aUnit),
    };
  }

  return { compatible: false };
}

function formatQuantityPrefix(amount: number | null, unit: string): string {
  if (amount === null || amount <= 0) return "";
  const cu = canonicalUnit(unit);
  const formatted =
    cu === "g" || cu === "kg" || cu === "ml" || cu === "l"
      ? formatGermanNumber(amount)
      : formatKitchenFraction(amount);
  return cu && cu !== "Stück" ? `${formatted} ${cu}` : formatted;
}

function combineIncompatible(
  existingRawTitle: string,
  existingName: string,
  incomingAmount: number | null,
  incomingUnit: string
): string {
  const cleanName = cleanIngredientDisplayName(existingName) || existingName;
  const incomingPrefix = formatQuantityPrefix(incomingAmount, incomingUnit);
  if (!incomingPrefix) return existingRawTitle;

  const escapedName = cleanName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const existingWithoutTrailingName = existingRawTitle
    .replace(new RegExp(`\\s+${escapedName}$`, "i"), "")
    .trim();

  if (existingWithoutTrailingName === existingRawTitle) {
    return `${existingRawTitle} + ${incomingPrefix}`.trim();
  }
  return `${existingWithoutTrailingName} + ${incomingPrefix} ${cleanName}`.trim();
}

const PRODUCE_REGEX =
  /\b(kartoffel|brokkoli|broccoli|zwiebel|frühlingszwiebel|knoblauch|möhre|karotte|tomate|kirschtomate|apfel|spinat|babyspinat|paprika|gurke|zitrone|limette|petersilie|basilikum|champignon|pilz|lauch|porree|salat|zucchini|blumenkohl|aubergine|avocado|ingwer|sellerie|kräuter|banane|beere|erdbeere|birne|orange)\b/i;

const CHILLED_REGEX =
  /\b(sahne|schlagsahne|käse|gouda|emmentaler|mozzarella|parmesan|feta|butter|margarine|milch|ei|frischkäse|quark|joghurt|schmand|creme fraiche|crème fraîche|hackfleisch|rinderhackfleisch|fleisch|hähnchen|hühnchen|pute|schinken|speck|lachs|fisch|gnocchi|hefe|tofu|blätterteig|pizzateig)\b/i;

const BAKERY_REGEX =
  /\b(brot|brötchen|baguette|toast|semmel|ciabatta|laugen|croissant|paniermehl)\b/i;

const BEVERAGE_REGEX =
  /\b(mineralwasser|sprudel|saft|apfelsaft|orangensaft|wein|weißwein|rotwein|bier|cola|limo|kaffee|espresso|tee)\b/i;

const PANTRY_REGEX =
  /\b(nudel|spaghetti|penne|fusilli|macaroni|tagliatelle|reis|weizenmehl|mehl|dinkelmehl|zucker|puderzucker|vanillezucker|olivenöl|öl|sonnenblumenöl|rapsöl|passierte|stückige|tomatenmark|gemüsebrühe|brühe|muskat|muskatnuss|oregano|zimt|backpulver|natron|salz|pfeffer|essig|balsamico|senf|honig|haferflocken|linse|bohne|kichererbse|kokosmilch|sojasoße|kakao|schokolade|nuss|mandel|walnuss|haselnuss)\b/i;

export function inferFamilyOsShoppingCategory(
  normalizedName: string,
  rawName = ""
): FamilyOsShoppingCategory {
  const combined = `${normalizedName} ${rawName}`.toLowerCase();

  // Passierte / stückige Tomaten in Dose oder Packung gehören in den Vorrat (vor Obst & Gemüse prüfen)
  if (
    /\b(passierte|stückige|gehackte|geschälte)\s+tomate|\btomatenmark\b/i.test(
      combined
    )
  ) {
    return "Vorrat";
  }

  if (PRODUCE_REGEX.test(combined)) return "Obst & Gemüse";
  if (CHILLED_REGEX.test(combined)) return "Kühlregal";
  if (BAKERY_REGEX.test(combined)) return "Backwaren";
  if (BEVERAGE_REGEX.test(combined)) return "Getränke";
  if (PANTRY_REGEX.test(combined)) return "Vorrat";
  return "Sonstiges";
}

function appendRecipeProvenanceNote(
  existingNotes: string | null | undefined,
  recipeTitle?: string
): string | null {
  const cleanTitle = recipeTitle?.trim();
  if (!cleanTitle) return existingNotes ?? null;

  const marker = `Aus Kochbuch: ${cleanTitle}`;
  const current = existingNotes?.trim() ?? "";
  if (!current) return marker;
  if (current.toLowerCase().includes(cleanTitle.toLowerCase())) {
    return current;
  }
  return `${current} · ${marker}`;
}

export function planShoppingListSync(
  existingOpenItems: FamilyOsOpenItem[],
  incoming: ShoppingTransferItem[],
  recipeTitle?: string
): SyncPlan {
  // 1. Zuerst Dubletten innerhalb der neuen Auswahl zusammenführen
  const consolidatedIncoming: Array<{
    name: string;
    normalizedName: string;
    amount: number | null;
    unit: string;
    shoppingCategory: FamilyOsShoppingCategory;
    compoundTitle?: string;
  }> = [];

  for (const rawItem of incoming) {
    const cleanName = cleanIngredientDisplayName(rawItem.name) || rawItem.name.trim();
    const norm = normalizeGermanIngredientName(
      rawItem.normalizedName?.trim() || cleanName
    );
    const shoppingCategory =
      rawItem.shoppingCategory ?? inferFamilyOsShoppingCategory(norm, cleanName);

    const existingBatchIdx = consolidatedIncoming.findIndex(
      (entry) => entry.normalizedName === norm
    );

    if (existingBatchIdx === -1) {
      consolidatedIncoming.push({
        name: cleanName,
        normalizedName: norm,
        amount: rawItem.amount,
        unit: canonicalUnit(rawItem.unit ?? ""),
        shoppingCategory,
      });
    } else {
      const target = consolidatedIncoming[existingBatchIdx];
      if (target.compoundTitle) {
        target.compoundTitle = combineIncompatible(
          target.compoundTitle,
          target.name,
          rawItem.amount,
          rawItem.unit ?? ""
        );
      } else {
        const merged = tryMergeAmounts(
          target.amount,
          target.unit,
          rawItem.amount,
          rawItem.unit ?? ""
        );
        if (merged.compatible) {
          target.amount = merged.amount;
          target.unit = merged.unit;
        } else {
          target.compoundTitle = combineIncompatible(
            formatShoppingItemLabel(target.amount, target.unit, target.name),
            target.name,
            rawItem.amount,
            rawItem.unit ?? ""
          );
        }
      }
    }
  }

  // 2. Gegen bestehende offene FamilyOS-Einträge abgleichen
  const parsedExisting = existingOpenItems.map((item) => ({
    id: item.id,
    rawTitle: item.title,
    existingCategory: item.shopping_category ?? null,
    existingNotes: item.notes ?? null,
    parsed: parseShoppingItemTitle(item.title),
  }));

  const updatesMap = new Map<string, PlannedUpdate>();
  const inserts: PlannedInsert[] = [];

  for (const item of consolidatedIncoming) {
    const match = parsedExisting.find(
      (ex) => ex.parsed.normalizedName === item.normalizedName
    );

    if (!match) {
      inserts.push({
        title:
          item.compoundTitle ??
          formatShoppingItemLabel(item.amount, item.unit, item.name),
        shoppingCategory: item.shoppingCategory,
        notes: appendRecipeProvenanceNote(null, recipeTitle),
      });
      continue;
    }

    const prevUpdate = updatesMap.get(match.id);
    const currentTitle = prevUpdate ? prevUpdate.newTitle : match.rawTitle;
    const currentParsed = parseShoppingItemTitle(currentTitle);

    let newTitle: string;
    if (item.compoundTitle || currentParsed.isCompound) {
      const prefix = item.compoundTitle
        ? item.compoundTitle
        : formatQuantityPrefix(item.amount, item.unit);
      newTitle = item.compoundTitle
        ? `${currentTitle} + ${prefix}`
        : combineIncompatible(
            currentTitle,
            currentParsed.name,
            item.amount,
            item.unit
          );
    } else {
      const merged = tryMergeAmounts(
        currentParsed.amount,
        currentParsed.unit,
        item.amount,
        item.unit
      );
      if (merged.compatible) {
        newTitle = formatShoppingItemLabel(
          merged.amount,
          merged.unit,
          currentParsed.name || item.name
        );
      } else {
        newTitle = combineIncompatible(
          currentTitle,
          currentParsed.name || item.name,
          item.amount,
          item.unit
        );
      }
    }

    const nextNotes = appendRecipeProvenanceNote(
      prevUpdate ? prevUpdate.notes : match.existingNotes,
      recipeTitle
    );

    updatesMap.set(match.id, {
      id: match.id,
      previousTitle: match.rawTitle,
      newTitle,
      ...(match.existingCategory ? {} : { shoppingCategory: item.shoppingCategory }),
      ...(nextNotes !== match.existingNotes ? { notes: nextNotes } : {}),
    });
  }

  const updates = Array.from(updatesMap.values());
  return {
    updates,
    inserts,
    summary: {
      addedCount: inserts.length,
      updatedCount: updates.length,
    },
  };
}

async function resolveShoppingListId(supabase: SupabaseClient): Promise<string> {
  if (familyOsConfig.shoppingListId) {
    return familyOsConfig.shoppingListId;
  }

  const idCol = familyOsConfig.columns.id;

  // 1. Bevorzugt geteilte FamilyOS-Liste mit list_type = 'shopping'
  const { data: typedList } = await supabase
    .from(familyOsConfig.listsTable)
    .select(idCol)
    .eq("is_shared", true)
    .eq("list_type", familyOsConfig.shoppingListType)
    .order("is_pinned", { ascending: false })
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (typedList) {
    const idVal = (typedList as unknown as Record<string, unknown>)[idCol];
    if (typeof idVal === "string") return idVal;
  }

  // 2. Fallback über Namen ("Einkaufsliste")
  const { data: namedList } = await supabase
    .from(familyOsConfig.listsTable)
    .select(idCol)
    .ilike("name", `%${familyOsConfig.shoppingListName}%`)
    .order("is_shared", { ascending: false })
    .order("sort_order", { ascending: true })
    .limit(1)
    .maybeSingle();

  if (namedList) {
    const idVal = (namedList as unknown as Record<string, unknown>)[idCol];
    if (typeof idVal === "string") return idVal;
  }

  throw new Error(
    "Keine geteilte FamilyOS-Einkaufsliste gefunden. Bitte öffne FamilyOS einmalig (legt die Einkaufsliste automatisch an) oder setze FAMILYOS_SHOPPING_LIST_ID."
  );
}

export async function fetchOpenFamilyOsItems(
  supabase: SupabaseClient
): Promise<{ items: FamilyOsOpenItem[]; listId: string }> {
  const listId = await resolveShoppingListId(supabase);
  const cols = familyOsConfig.columns;

  const { data, error } = await supabase
    .from(familyOsConfig.shoppingTable)
    .select(
      `${cols.id}, ${cols.title}, ${cols.completed}, ${cols.shoppingCategory}, ${cols.notes}`
    )
    .eq(cols.listId, listId)
    .eq(cols.completed, false)
    .order("created_at", { ascending: false });

  if (error) {
    throw new Error(
      `FamilyOS-Einkaufsliste (${familyOsConfig.shoppingTable}) konnte nicht gelesen werden: ${error.message}`
    );
  }

  const items: FamilyOsOpenItem[] = (
    (data ?? []) as unknown as Array<Record<string, unknown>>
  ).map((row) => {
    const catVal = row[cols.shoppingCategory];
    const notesVal = row[cols.notes];
    return {
      id: String(row[cols.id]),
      title: String(row[cols.title] ?? ""),
      completed: Boolean(row[cols.completed]),
      shopping_category: typeof catVal === "string" ? catVal : null,
      notes: typeof notesVal === "string" ? notesVal : null,
    };
  });

  return { items, listId };
}

async function resolveValidProfileCreatedBy(
  supabase: SupabaseClient,
  userId: string | null
): Promise<string | null> {
  if (!userId) return null;
  try {
    const { data } = await supabase
      .from("profiles")
      .select("id")
      .eq("id", userId)
      .maybeSingle();
    return data?.id ? String(data.id) : null;
  } catch {
    return null;
  }
}

export async function syncToFamilyOsSupabase(
  supabase: SupabaseClient,
  userId: string | null,
  incoming: ShoppingTransferItem[],
  recipeTitle?: string
): Promise<{ addedCount: number; updatedCount: number; items: FamilyOsOpenItem[] }> {
  const { items: existingOpen, listId } = await fetchOpenFamilyOsItems(supabase);
  const plan = planShoppingListSync(existingOpen, incoming, recipeTitle);
  const cols = familyOsConfig.columns;
  const validCreatedBy = await resolveValidProfileCreatedBy(supabase, userId);

  for (const upd of plan.updates) {
    const updatePayload: Record<string, unknown> = {
      [cols.title]: upd.newTitle,
    };
    if (upd.shoppingCategory) {
      updatePayload[cols.shoppingCategory] = upd.shoppingCategory;
    }
    if (upd.notes !== undefined) {
      updatePayload[cols.notes] = upd.notes;
    }

    const { error } = await supabase
      .from(familyOsConfig.shoppingTable)
      .update(updatePayload)
      .eq(cols.id, upd.id);
    if (error) {
      throw new Error(`FamilyOS-Eintrag konnte nicht aktualisiert werden: ${error.message}`);
    }
  }

  if (plan.inserts.length > 0) {
    const insertRows = plan.inserts.map((ins) => {
      const row: Record<string, unknown> = {
        [cols.listId]: listId,
        [cols.title]: ins.title,
        [cols.completed]: false,
        [cols.assignedTo]: "unassigned",
        [cols.shoppingCategory]: ins.shoppingCategory,
        [cols.notes]: ins.notes,
      };
      if (validCreatedBy) {
        row[cols.createdBy] = validCreatedBy;
      }
      return row;
    });

    const { error } = await supabase
      .from(familyOsConfig.shoppingTable)
      .insert(insertRows);
    if (error) {
      throw new Error(`FamilyOS-Einträge konnten nicht angelegt werden: ${error.message}`);
    }
  }

  const refreshed = await fetchOpenFamilyOsItems(supabase);
  return {
    addedCount: plan.summary.addedCount,
    updatedCount: plan.summary.updatedCount,
    items: refreshed.items,
  };
}
