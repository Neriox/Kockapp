import type { CookbookIngredient, ScalingType } from "@/types/cookbook";

export interface ScaledIngredient {
  ingredient: CookbookIngredient;
  amount: number | null;
  unit: string;
  displayAmount: string;
  roundingNote: string | null;
  estimatedGramsOrMl: number;
}

export interface MixtopfWarning {
  shouldWarn: boolean;
  estimatedTotalMl: number;
  estimatedLitersFormatted: string;
  message: string | null;
}

const EGG_REGEX = /\b(ei|eier|eigelb|eiweiß|eiweiss)\b/i;
const INDIVISIBLE_UNIT_REGEX = /^(dose|dosen|packung|packungen|becher|glas|gläser|flasche|flaschen|päckchen)$/i;
const NON_FOOD_FIXED_REGEX = /\b(form|auflaufform|springform|backblech|blech|kastenform|tarteform)\b/i;

export function formatGermanNumber(value: number): string {
  const rounded = Math.round(value * 100) / 100;
  if (Number.isInteger(rounded)) {
    return String(rounded);
  }
  return rounded.toFixed(2).replace(/\.?0+$/, "").replace(".", ",");
}

export function formatKitchenFraction(value: number): string {
  const roundedQuarter = Math.round(value * 4) / 4;
  if (Math.abs(value - roundedQuarter) < 0.02) {
    const whole = Math.floor(roundedQuarter);
    const frac = Math.round((roundedQuarter - whole) * 4);
    const fracChar =
      frac === 1 ? "¼" : frac === 2 ? "½" : frac === 3 ? "¾" : "";

    if (whole === 0 && fracChar) return fracChar;
    if (whole > 0 && fracChar) return `${whole}${fracChar}`;
    return String(whole);
  }
  return formatGermanNumber(value);
}

export function formatThermomixTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  if (total < 60) {
    return `${total} Sek.`;
  }
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  if (secs === 0) {
    return `${mins} Min.`;
  }
  return `${mins} Min. ${secs} Sek.`;
}

export function formatTimerClock(seconds: number): string {
  const total = Math.max(0, Math.round(seconds));
  const hrs = Math.floor(total / 3600);
  const mins = Math.floor((total % 3600) / 60);
  const secs = total % 60;
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
  }
  return `${String(mins).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

function roundLinearBase(value: number): number {
  if (value <= 0) return 1;
  if (value < 20) {
    return Math.max(1, Math.round(value));
  }
  if (value < 100) {
    return Math.round(value / 5) * 5;
  }
  if (value < 500) {
    return Math.round(value / 10) * 10;
  }
  return Math.round(value / 25) * 25;
}

function estimateGramsOrMl(
  amount: number | null,
  unit: string,
  name: string,
  scalingType: ScalingType
): number {
  if (amount === null || amount <= 0) return 0;
  if (scalingType === "fixed" || NON_FOOD_FIXED_REGEX.test(name)) return 0;

  const u = unit.trim().toLowerCase();
  if (u === "g" || u === "ml") return amount;
  if (u === "kg" || u === "l") return amount * 1000;
  if (u === "el") return amount * 15;
  if (u === "tl") return amount * 5;
  if (u === "dose" || u === "dosen") return amount * 400;
  if (u === "becher" || u === "packung" || u === "packungen") return amount * 200;
  if (u === "prise" || u === "prisen" || u === "zehe" || u === "zehen" || u === "bund") {
    return amount * 10;
  }
  if (u === "stück" || u === "stk" || u === "") {
    if (EGG_REGEX.test(name)) return amount * 60;
    return amount * 100;
  }
  return amount * 50;
}

export function scaleIngredient(
  ingredient: CookbookIngredient,
  baseServings: number,
  targetServings: number,
  fraction = 1
): ScaledIngredient {
  const safeBase = Math.max(1, baseServings);
  const safeTarget = Math.max(1, targetServings);
  const factor = safeTarget / safeBase;
  const safeFraction = fraction > 0 && fraction <= 1 ? fraction : 1;
  const unit = (ingredient.unit ?? "").trim();
  const scalingType = ingredient.scaling_type;

  // 1. Nach Geschmack
  if (scalingType === "to_taste" || ingredient.amount === null) {
    return {
      ingredient,
      amount: null,
      unit,
      displayAmount: "",
      roundingNote: null,
      estimatedGramsOrMl: 0,
    };
  }

  const origAmount = Number(ingredient.amount);

  // 2. Fix (z. B. Auflaufform, Backblech)
  if (scalingType === "fixed") {
    return {
      ingredient,
      amount: origAmount,
      unit,
      displayAmount: formatKitchenFraction(origAmount),
      roundingNote: null,
      estimatedGramsOrMl: estimateGramsOrMl(origAmount, unit, ingredient.name, scalingType),
    };
  }

  // 3. Gewürze / Kräuter / Öl / Prisen (niemals 0!)
  if (scalingType === "spice") {
    const rawTotal =
      factor > 1
        ? origAmount * (1 + (factor - 1) * 0.75)
        : origAmount * factor;

    const defaultMin = unit.toLowerCase() === "prise" ? 1 : 0.5;
    const minFloor = ingredient.min_amount !== null ? Math.max(0.25, ingredient.min_amount) : defaultMin;
    const clampedTotal = Math.max(minFloor, rawTotal);

    const withFraction =
      safeFraction < 1 ? Math.max(0.25, clampedTotal * safeFraction) : clampedTotal;
    const finalAmount = Math.max(0.25, Math.round(withFraction * 4) / 4);

    return {
      ingredient,
      amount: finalAmount,
      unit,
      displayAmount: formatKitchenFraction(finalAmount),
      roundingNote: null,
      estimatedGramsOrMl: estimateGramsOrMl(finalAmount, unit, ingredient.name, scalingType),
    };
  }

  // 4. Stückzahlen (Eier, Zwiebeln, Paprika, Dosen, Packungen)
  if (scalingType === "discrete") {
    const isEgg = EGG_REGEX.test(ingredient.name);
    const isIndivisible = isEgg || INDIVISIBLE_UNIT_REGEX.test(unit);
    const minFloor =
      ingredient.min_amount !== null
        ? Math.max(isIndivisible ? 1 : 0.5, ingredient.min_amount)
        : isIndivisible
          ? 1
          : 0.5;

    const rawTotal = origAmount * factor;
    let roundedTotal: number;

    if (isEgg) {
      roundedTotal = Math.max(minFloor, Math.round(rawTotal));
    } else if (rawTotal < 3) {
      roundedTotal = Math.max(minFloor, Math.round(rawTotal * 2) / 2);
    } else {
      roundedTotal = Math.max(minFloor, Math.round(rawTotal));
    }

    let roundingNote: string | null = null;
    if (safeTarget !== safeBase && safeFraction === 1 && rawTotal > 0) {
      const deviation = Math.abs(roundedTotal - rawTotal) / rawTotal;
      if (deviation > 0.15) {
        const direction = roundedTotal >= rawTotal ? "Aufgerundet" : "Abgerundet";
        const labelUnit =
          unit && unit.toLowerCase() !== "stück"
            ? unit
            : isEgg
              ? roundedTotal === 1
                ? "Ei"
                : "Eier"
              : ingredient.name;
        roundingNote = `${direction} von ${formatGermanNumber(rawTotal)} auf ${formatKitchenFraction(roundedTotal)} ${labelUnit}`;
      }
    }

    const finalAmount =
      safeFraction < 1
        ? Math.max(0.25, Math.round(roundedTotal * safeFraction * 4) / 4)
        : roundedTotal;

    return {
      ingredient,
      amount: finalAmount,
      unit,
      displayAmount: formatKitchenFraction(finalAmount),
      roundingNote,
      estimatedGramsOrMl: estimateGramsOrMl(finalAmount, unit, ingredient.name, scalingType),
    };
  }

  // 5. Linear (Gewichte, Volumen, Löffelmengen)
  const lowerUnit = unit.toLowerCase();
  if (lowerUnit === "el" || lowerUnit === "tl") {
    const raw = origAmount * factor * safeFraction;
    const rounded =
      factor === 1 && safeFraction === 1
        ? origAmount
        : Math.max(0.5, Math.round(raw * 2) / 2);
    return {
      ingredient,
      amount: rounded,
      unit,
      displayAmount: formatKitchenFraction(rounded),
      roundingNote: null,
      estimatedGramsOrMl: estimateGramsOrMl(rounded, unit, ingredient.name, scalingType),
    };
  }

  let baseUnit = unit;
  let baseAmount = origAmount;

  if (lowerUnit === "kg") {
    baseUnit = "g";
    baseAmount = origAmount * 1000;
  } else if (lowerUnit === "l") {
    baseUnit = "ml";
    baseAmount = origAmount * 1000;
  }

  const rawBase = baseAmount * factor * safeFraction;
  const roundedBase =
    factor === 1 && safeFraction === 1 ? baseAmount : roundLinearBase(rawBase);

  let outAmount = roundedBase;
  let outUnit = baseUnit;

  if (baseUnit.toLowerCase() === "g" && roundedBase >= 1000) {
    outAmount = Math.round((roundedBase / 1000) * 100) / 100;
    outUnit = "kg";
  } else if (baseUnit.toLowerCase() === "ml" && roundedBase >= 1000) {
    outAmount = Math.round((roundedBase / 1000) * 100) / 100;
    outUnit = "l";
  }

  return {
    ingredient,
    amount: outAmount,
    unit: outUnit,
    displayAmount: formatGermanNumber(outAmount),
    roundingNote: null,
    estimatedGramsOrMl: estimateGramsOrMl(outAmount, outUnit, ingredient.name, scalingType),
  };
}

export function scaleIngredientsList(
  ingredients: CookbookIngredient[],
  baseServings: number,
  targetServings: number
): ScaledIngredient[] {
  return ingredients.map((ing) => scaleIngredient(ing, baseServings, targetServings, 1));
}

export function checkMixtopfOverflow(
  isThermomix: boolean,
  baseServings: number,
  targetServings: number,
  scaledIngredients: ScaledIngredient[]
): MixtopfWarning {
  const estimatedTotalMl = scaledIngredients.reduce(
    (sum, item) => sum + item.estimatedGramsOrMl,
    0
  );
  const liters = Math.max(0.1, Math.round((estimatedTotalMl / 1000) * 10) / 10);
  const estimatedLitersFormatted = formatGermanNumber(liters);

  if (!isThermomix) {
    return {
      shouldWarn: false,
      estimatedTotalMl,
      estimatedLitersFormatted,
      message: null,
    };
  }

  const factor = targetServings / Math.max(1, baseServings);
  const exceedsCapacity = estimatedTotalMl > 2000;
  const largeBatch = targetServings >= 8 && factor >= 1.75;

  if (!exceedsCapacity && !largeBatch) {
    return {
      shouldWarn: false,
      estimatedTotalMl,
      estimatedLitersFormatted,
      message: null,
    };
  }

  return {
    shouldWarn: true,
    estimatedTotalMl,
    estimatedLitersFormatted,
    message: `Mixtopf-Hinweis: Große Gesamtmenge (ca. ${estimatedLitersFormatted} l) – passt ggf. nicht komplett in den Mixtopf (max. 2,2 l). Tipp: In 2 Durchgängen oder im großen Topf zubereiten.`,
  };
}
