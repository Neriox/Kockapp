import type { SupabaseClient } from "@supabase/supabase-js";
import { familyOsConfig } from "@/lib/familyos-config";
import { formatGermanNumber, formatKitchenFraction } from "@/lib/scaling";
import type { FamilyOsOpenItem } from "@/types/cookbook";

export interface ShoppingTransferItem {
  name: string;
  normalizedName?: string;
  amount: number | null;
  unit: string;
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
}

export interface PlannedInsert {
  title: string;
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

export function planShoppingListSync(
  existingOpenItems: FamilyOsOpenItem[],
  incoming: ShoppingTransferItem[]
): SyncPlan {
  // 1. Zuerst Dubletten innerhalb der neuen Auswahl zusammenführen
  const consolidatedIncoming: Array<{
    name: string;
    normalizedName: string;
    amount: number | null;
    unit: string;
    compoundTitle?: string;
  }> = [];

  for (const rawItem of incoming) {
    const cleanName = cleanIngredientDisplayName(rawItem.name) || rawItem.name.trim();
    const norm = normalizeGermanIngredientName(
      rawItem.normalizedName?.trim() || cleanName
    );

    const existingBatchIdx = consolidatedIncoming.findIndex(
      (entry) => entry.normalizedName === norm
    );

    if (existingBatchIdx === -1) {
      consolidatedIncoming.push({
        name: cleanName,
        normalizedName: norm,
        amount: rawItem.amount,
        unit: canonicalUnit(rawItem.unit ?? ""),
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

    updatesMap.set(match.id, {
      id: match.id,
      previousTitle: match.rawTitle,
      newTitle,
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

async function resolveShoppingListId(supabase: SupabaseClient): Promise<string | null> {
  if (familyOsConfig.shoppingListId) {
    return familyOsConfig.shoppingListId;
  }
  const { data, error } = await supabase
    .from(familyOsConfig.listsTable)
    .select(familyOsConfig.columns.id)
    .ilike("name", `%${familyOsConfig.shoppingListName}%`)
    .limit(1)
    .maybeSingle();

  if (error || !data) {
    return null;
  }
  const idVal = (data as unknown as Record<string, unknown>)[familyOsConfig.columns.id];
  return typeof idVal === "string" ? idVal : null;
}

export async function fetchOpenFamilyOsItems(
  supabase: SupabaseClient
): Promise<{ items: FamilyOsOpenItem[]; listId: string | null }> {
  const listId = await resolveShoppingListId(supabase);
  const cols = familyOsConfig.columns;

  let query = supabase
    .from(familyOsConfig.shoppingTable)
    .select(`${cols.id}, ${cols.title}, ${cols.completed}`)
    .eq(cols.completed, false);

  if (listId) {
    query = query.eq(cols.listId, listId);
  }

  const { data, error } = await query;
  if (error) {
    throw new Error(
      `FamilyOS-Einkaufsliste (${familyOsConfig.shoppingTable}) konnte nicht gelesen werden: ${error.message}`
    );
  }

  const items: FamilyOsOpenItem[] = ((data ?? []) as unknown as Array<Record<string, unknown>>).map(
    (row) => ({
      id: String(row[cols.id]),
      title: String(row[cols.title] ?? ""),
      completed: Boolean(row[cols.completed]),
    })
  );

  return { items, listId };
}

export async function syncToFamilyOsSupabase(
  supabase: SupabaseClient,
  userId: string | null,
  incoming: ShoppingTransferItem[]
): Promise<{ addedCount: number; updatedCount: number; items: FamilyOsOpenItem[] }> {
  const { items: existingOpen, listId } = await fetchOpenFamilyOsItems(supabase);
  const plan = planShoppingListSync(existingOpen, incoming);
  const cols = familyOsConfig.columns;

  for (const upd of plan.updates) {
    const { error } = await supabase
      .from(familyOsConfig.shoppingTable)
      .update({ [cols.title]: upd.newTitle })
      .eq(cols.id, upd.id);
    if (error) {
      throw new Error(`FamilyOS-Eintrag konnte nicht aktualisiert werden: ${error.message}`);
    }
  }

  if (plan.inserts.length > 0) {
    const insertRows = plan.inserts.map((ins) => {
      const row: Record<string, unknown> = {
        [cols.title]: ins.title,
        [cols.completed]: false,
      };
      if (listId) row[cols.listId] = listId;
      if (userId) row[cols.createdBy] = userId;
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
