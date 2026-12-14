import { describe, it, expect } from "vitest";
import {
  checkMixtopfOverflow,
  formatGermanNumber,
  formatKitchenFraction,
  formatThermomixTime,
  scaleIngredient,
  scaleIngredientsList,
} from "@/lib/scaling";
import { SEED_RECIPES } from "@/lib/seed-recipes";
import type { CookbookIngredient } from "@/types/cookbook";

function makeIng(overrides: Partial<CookbookIngredient>): CookbookIngredient {
  return {
    id: "test-ing",
    recipe_id: "test-recipe",
    sort_order: 1,
    group_name: null,
    name: "Testzutat",
    normalized_name: "testzutat",
    amount: 100,
    unit: "g",
    scaling_type: "linear",
    min_amount: null,
    preparation_note: null,
    ...overrides,
  };
}

describe("formatGermanNumber & formatKitchenFraction", () => {
  it("formatiert deutsche Dezimalzahlen sauber ohne unnötige Nullen", () => {
    expect(formatGermanNumber(1.25)).toBe("1,25");
    expect(formatGermanNumber(1.5)).toBe("1,5");
    expect(formatGermanNumber(40)).toBe("40");
  });

  it("formatiert Küchenbrüche sauber", () => {
    expect(formatKitchenFraction(0.25)).toBe("¼");
    expect(formatKitchenFraction(0.5)).toBe("½");
    expect(formatKitchenFraction(0.75)).toBe("¾");
    expect(formatKitchenFraction(1.5)).toBe("1½");
    expect(formatKitchenFraction(2)).toBe("2");
  });

  it("formatiert Thermomix-Zeiten lesbar", () => {
    expect(formatThermomixTime(10)).toBe("10 Sek.");
    expect(formatThermomixTime(90)).toBe("1 Min. 30 Sek.");
    expect(formatThermomixTime(300)).toBe("5 Min.");
  });
});

describe("scaleIngredient", () => {
  it("skaliert lineare Gewichte küchentauglich und rechnet >= 1000 g in kg um", () => {
    // 75 g * 0.5 = 37.5 g -> 40 g (5er-Schritte zwischen 20 und 99)
    const cheese = makeIng({ name: "Käse", amount: 75, unit: "g", scaling_type: "linear" });
    const halved = scaleIngredient(cheese, 4, 2);
    expect(halved.amount).toBe(40);
    expect(halved.displayAmount).toBe("40");
    expect(halved.unit).toBe("g");

    // 133 g bei 3/3? Teste Faktor 1.33 * 100 = 133 -> 130 g (10er-Schritte 100..499)
    const flour = makeIng({ name: "Mehl", amount: 100, unit: "g", scaling_type: "linear" });
    const scaled133 = scaleIngredient(flour, 3, 4);
    expect(scaled133.amount).toBe(130);

    // 370 g * 2 = 740 g -> 750 g (25er-Schritte >= 500)
    const broth = makeIng({ name: "Brühe", amount: 370, unit: "ml", scaling_type: "linear" });
    const scaled740 = scaleIngredient(broth, 2, 4);
    expect(scaled740.amount).toBe(750);

    // 800 g * 2 = 1600 g -> 1,6 kg
    const potatoes = makeIng({ name: "Kartoffeln", amount: 800, unit: "g", scaling_type: "linear" });
    const doubled = scaleIngredient(potatoes, 4, 8);
    expect(doubled.amount).toBe(1.6);
    expect(doubled.unit).toBe("kg");
    expect(doubled.displayAmount).toBe("1,6");
  });

  it("erhält Eier bei 1 -> min. 1 und zeigt Rundungshinweis bei > 15% Abweichung", () => {
    const egg = makeIng({
      name: "Ei",
      amount: 1,
      unit: "Stück",
      scaling_type: "discrete",
      min_amount: 1,
    });
    const halved = scaleIngredient(egg, 4, 2);
    expect(halved.amount).toBe(1);
    expect(halved.displayAmount).toBe("1");
    expect(halved.roundingNote).toContain("Aufgerundet");
  });

  it("lässt Gewürze beim Runterrechnen nie auf 0 fallen und dämpft beim Hochrechnen", () => {
    const nutmeg = makeIng({
      name: "Muskatnuss",
      amount: 1,
      unit: "Prise",
      scaling_type: "spice",
      min_amount: 1,
    });
    const halved = scaleIngredient(nutmeg, 4, 2);
    expect(halved.amount).toBe(1);
    expect(halved.displayAmount).toBe("1");

    const oil = makeIng({
      name: "Olivenöl",
      amount: 2,
      unit: "EL",
      scaling_type: "spice",
      min_amount: 0.5,
    });
    // f = 2 -> gedämpft: 2 * (1 + (2 - 1) * 0.75) = 3.5 -> 3½
    const doubled = scaleIngredient(oil, 4, 8);
    expect(doubled.amount).toBe(3.5);
    expect(doubled.displayAmount).toBe("3½");
  });

  it("lässt fixed und to_taste unverändert", () => {
    const pan = makeIng({
      name: "Auflaufform",
      amount: 1,
      unit: "Stück",
      scaling_type: "fixed",
    });
    expect(scaleIngredient(pan, 4, 10).amount).toBe(1);

    const salt = makeIng({
      name: "Salz & Pfeffer",
      amount: null,
      unit: "",
      scaling_type: "to_taste",
    });
    expect(scaleIngredient(salt, 4, 8).amount).toBeNull();
    expect(scaleIngredient(salt, 4, 8).displayAmount).toBe("");
  });

  it("unterstützt schrittbezogene Teilmengen (fraction)", () => {
    const cheese = makeIng({ name: "Käse", amount: 150, unit: "g", scaling_type: "linear" });
    const halfStep = scaleIngredient(cheese, 4, 4, 0.5);
    expect(halfStep.amount).toBe(75);
    expect(halfStep.displayAmount).toBe("75");
  });
});

describe("Härtetest 1: Brokkoli-Kartoffel-Auflauf (4 -> 2 und 4 -> 8 Portionen)", () => {
  const auflauf = SEED_RECIPES.find((r) => r.id === "seed-brokkoli-kartoffel-auflauf")!;

  it("skaliert von 4 auf 2 Portionen ohne Verlust von Ei oder Muskat", () => {
    const scaled = scaleIngredientsList(auflauf.ingredients, 4, 2);
    const byName = Object.fromEntries(scaled.map((s) => [s.ingredient.normalized_name, s]));

    expect(byName.kartoffeln.amount).toBe(400);
    expect(byName.brokkoli.amount).toBe(200);
    expect(byName["käse"].amount).toBe(75);
    expect(byName.ei.amount).toBe(1);
    expect(byName.muskatnuss.amount).toBe(1);

    const warning = checkMixtopfOverflow(true, 4, 2, scaled);
    expect(warning.shouldWarn).toBe(false);
  });

  it("löst bei 8 Portionen automatisch die Mixtopf-Überlauf-Warnung aus", () => {
    const scaled = scaleIngredientsList(auflauf.ingredients, 4, 8);
    const warning = checkMixtopfOverflow(true, 4, 8, scaled);
    expect(warning.shouldWarn).toBe(true);
    expect(warning.estimatedTotalMl).toBeGreaterThan(2000);
    expect(warning.message).toContain("Mixtopf-Hinweis");
  });

  it("warnt nicht bei Nicht-Thermomix-Rezepten", () => {
    const scaled = scaleIngredientsList(auflauf.ingredients, 4, 10);
    const warning = checkMixtopfOverflow(false, 4, 10, scaled);
    expect(warning.shouldWarn).toBe(false);
  });
});
