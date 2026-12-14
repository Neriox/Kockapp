import { describe, it, expect } from "vitest";
import {
  formatShoppingItemLabel,
  inferFamilyOsShoppingCategory,
  normalizeGermanIngredientName,
  parseShoppingItemTitle,
  planShoppingListSync,
} from "@/lib/familyos-sync";
import type { FamilyOsOpenItem } from "@/types/cookbook";

describe("normalizeGermanIngredientName & parseShoppingItemTitle", () => {
  it("normalisiert deutsche Singular/Plural-Formen und ignoriert Klammer-Hinweise", () => {
    expect(normalizeGermanIngredientName("Kartoffeln (vorwiegend festkochend)")).toBe("kartoffel");
    expect(normalizeGermanIngredientName("Kartoffel")).toBe("kartoffel");
    expect(normalizeGermanIngredientName("Zwiebeln")).toBe("zwiebel");
    expect(normalizeGermanIngredientName("Eier")).toBe("ei");
    expect(normalizeGermanIngredientName("Möhren")).toBe("möhre");
    expect(normalizeGermanIngredientName("Karotten")).toBe("möhre");
  });

  it("zerlegt bestehende FamilyOS-Einkaufslistentexte sauber", () => {
    expect(parseShoppingItemTitle("500 g Kartoffeln")).toEqual({
      amount: 500,
      unit: "g",
      name: "Kartoffeln",
      normalizedName: "kartoffel",
      isCompound: false,
      rawTitle: "500 g Kartoffeln",
    });

    expect(parseShoppingItemTitle("1,5 l Gemüsebrühe")).toEqual({
      amount: 1.5,
      unit: "l",
      name: "Gemüsebrühe",
      normalizedName: "gemüsebrühe",
      isCompound: false,
      rawTitle: "1,5 l Gemüsebrühe",
    });

    expect(parseShoppingItemTitle("2 Eier")).toEqual({
      amount: 2,
      unit: "Stück",
      name: "Eier",
      normalizedName: "ei",
      isCompound: false,
      rawTitle: "2 Eier",
    });
  });

  it("ordnet Zutaten automatisch den exakten FamilyOS-Supermarktkategorien zu", () => {
    expect(inferFamilyOsShoppingCategory("kartoffel", "Kartoffeln")).toBe("Obst & Gemüse");
    expect(inferFamilyOsShoppingCategory("brokkoli", "Brokkoli")).toBe("Obst & Gemüse");
    expect(inferFamilyOsShoppingCategory("käse", "Käse (gerieben)")).toBe("Kühlregal");
    expect(inferFamilyOsShoppingCategory("ei", "Eier")).toBe("Kühlregal");
    expect(inferFamilyOsShoppingCategory("spaghetti", "Spaghetti")).toBe("Vorrat");
    expect(inferFamilyOsShoppingCategory("tomaten", "Stückige Tomaten")).toBe("Vorrat");
    expect(inferFamilyOsShoppingCategory("baguette", "Baguette")).toBe("Backwaren");
    expect(inferFamilyOsShoppingCategory("backpapier", "Backpapier")).toBe("Sonstiges");
  });
});

describe("Härtetest 3: FamilyOS-Dubletten- & Mengen-Merge", () => {
  it("führt 500 g Kartoffeln + 500 g Kartoffeln zu genau einem Eintrag '1 kg Kartoffeln' zusammen", () => {
    // Schritt 1: Leere Einkaufsliste -> 500 g Kartoffeln anlegen
    const step1 = planShoppingListSync(
      [],
      [
        {
          name: "Kartoffeln (vorwiegend festkochend)",
          normalizedName: "kartoffel",
          amount: 500,
          unit: "g",
        },
      ],
      "Brokkoli-Kartoffel-Auflauf"
    );
    expect(step1.inserts).toEqual([
      {
        title: "500 g Kartoffeln",
        shoppingCategory: "Obst & Gemüse",
        notes: "Aus Kochbuch: Brokkoli-Kartoffel-Auflauf",
      },
    ]);
    expect(step1.updates).toHaveLength(0);

    // Schritt 2: Bestehender offener Eintrag in FamilyOS + nochmal 500 g Kartoffeln aus Rezept B
    const openInFamilyOs: FamilyOsOpenItem[] = [
      {
        id: "task-1",
        title: step1.inserts[0].title,
        completed: false,
        shopping_category: step1.inserts[0].shoppingCategory,
        notes: step1.inserts[0].notes,
      },
    ];
    const step2 = planShoppingListSync(
      openInFamilyOs,
      [
        {
          name: "Kartoffeln (Drillinge)",
          normalizedName: "kartoffel",
          amount: 500,
          unit: "g",
        },
      ],
      "Ofen-Kartoffeln mit Gnocchi"
    );
    expect(step2.inserts).toHaveLength(0);
    expect(step2.updates).toEqual([
      {
        id: "task-1",
        previousTitle: "500 g Kartoffeln",
        newTitle: "1 kg Kartoffeln",
        notes: "Aus Kochbuch: Brokkoli-Kartoffel-Auflauf · Aus Kochbuch: Ofen-Kartoffeln mit Gnocchi",
      },
    ]);

    // Auch wenn normalizedName im Plural übergeben wird ("kartoffeln")
    const stepPlural = planShoppingListSync(openInFamilyOs, [
      {
        name: "Kartoffeln (vorwiegend festkochend)",
        normalizedName: "kartoffeln",
        amount: 500,
        unit: "g",
      },
    ]);
    expect(stepPlural.inserts).toHaveLength(0);
    expect(stepPlural.updates[0]?.newTitle).toBe("1 kg Kartoffeln");
  });

  it("addiert kompatible Volumen (500 ml + 1 l = 1,5 l) und Stückzahlen (2 Eier + 3 Eier = 5 Eier)", () => {
    const open: FamilyOsOpenItem[] = [
      { id: "t-1", title: "500 ml Sahne", completed: false, shopping_category: "Kühlregal" },
      { id: "t-2", title: "2 Eier", completed: false, shopping_category: "Kühlregal" },
    ];
    const plan = planShoppingListSync(open, [
      { name: "Sahne", amount: 1, unit: "l" },
      { name: "Ei", amount: 3, unit: "Stück" },
    ]);

    expect(plan.inserts).toHaveLength(0);
    expect(plan.updates).toEqual([
      { id: "t-1", previousTitle: "500 ml Sahne", newTitle: "1,5 l Sahne" },
      { id: "t-2", previousTitle: "2 Eier", newTitle: "5 Eier" },
    ]);
  });

  it("kombiniert inkompatible Einheiten verlustfrei (Fall B: 1 Bund + 20 g Petersilie)", () => {
    const open: FamilyOsOpenItem[] = [
      { id: "t-pet", title: "1 Bund Petersilie", completed: false, shopping_category: "Obst & Gemüse" },
    ];
    const plan = planShoppingListSync(open, [
      { name: "Petersilie", amount: 20, unit: "g" },
    ]);

    expect(plan.inserts).toHaveLength(0);
    expect(plan.updates).toEqual([
      {
        id: "t-pet",
        previousTitle: "1 Bund Petersilie",
        newTitle: "1 Bund + 20 g Petersilie",
      },
    ]);
  });

  it("konsolidiert Dubletten auch innerhalb desselben Sendevorgangs", () => {
    const plan = planShoppingListSync([], [
      { name: "Butter", amount: 1, unit: "EL" },
      { name: "Butter", amount: 1, unit: "EL" },
      { name: "Brokkoli", amount: 400, unit: "g" },
    ]);

    expect(plan.inserts).toEqual([
      { title: "2 EL Butter", shoppingCategory: "Kühlregal", notes: null },
      { title: "400 g Brokkoli", shoppingCategory: "Obst & Gemüse", notes: null },
    ]);
    expect(formatShoppingItemLabel(1000, "g", "Brokkoli")).toBe("1 kg Brokkoli");
  });
});
