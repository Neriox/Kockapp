import { describe, expect, it } from "vitest";
import { extractStructuredRecipeFromHtml } from "../recipe-html-extractor";
import {
  extractThermomixFromText,
  parseIsoDurationMinutes,
  parseJsonLdRecipeFallback,
} from "../fallback-recipe-parser";

const REZEPTWELT_FIXTURE_HTML = `<!doctype html>
<html lang="de">
  <head>
    <title>Kartoffel-Lauch-Suppe von mkraus</title>
    <meta property="og:image" content="https://cdn.example.com/suppe.jpg" />
  </head>
  <body>
    <article itemscope itemtype="http://schema.org/Recipe">
      <h1 itemprop="name">Kartoffel-Lauch-Suppe</h1>
      <meta itemprop="prepTime" content="PT30M" />
      <meta itemprop="totalTime" content="PT35M" />
      <span itemprop="recipeYield">4</span>
      <ul>
        <li itemprop="recipeIngredient">300 g Kartoffeln, in Stücken</li>
        <li itemprop="recipeIngredient">250 g Lauch, in Stücken</li>
        <li itemprop="recipeIngredient">30 g Butter</li>
        <li itemprop="recipeIngredient">750 g Wasser</li>
        <li itemprop="recipeIngredient">2 TL Brühepulver oder -paste</li>
        <li itemprop="recipeIngredient">200 g Sahne</li>
        <li itemprop="recipeIngredient">Salz, Pfeffer, Muskat</li>
        <li itemprop="recipeIngredient">Schnittlauchröllchen, zum Bestreuen</li>
      </ul>
      <ol itemprop="recipeInstructions">
        <div itemprop="itemListElement" itemscope itemtype="https://schema.org/HowToStep">
          <meta itemprop="name" content="Schritt 1" />
          <li><span itemprop="text">Kartoffeln und Lauch waschen, schälen, 5 Sek./Stufe 5 zerkleinern. Butter zugeben, 3 Min./Varoma/Stufe 1 dünsten.</span></li>
        </div>
        <div itemprop="itemListElement" itemscope itemtype="https://schema.org/HowToStep">
          <meta itemprop="name" content="Schritt 2" />
          <li><span itemprop="text">Wasser und Brühepulver zugeben, 20 Min./100°C/Stufe 1 kochen.</span></li>
        </div>
        <div itemprop="itemListElement" itemscope itemtype="https://schema.org/HowToStep">
          <meta itemprop="name" content="Schritt 3" />
          <li><span itemprop="text">Anschließend die Suppe 10 Sek./Stufe 4-10 schrittweise ansteigend pürieren. Sahne unterrühren, 5 Sek./Stufe 3.</span></li>
        </div>
        <div itemprop="itemListElement" itemscope itemtype="https://schema.org/HowToStep">
          <meta itemprop="name" content="Schritt 4" />
          <li><span itemprop="text">Sofort mit Schnittlauchröllchen bestreut servieren.</span></li>
        </div>
      </ol>
    </article>
  </body>
</html>`;

describe("extractStructuredRecipeFromHtml & fallback parser", () => {
  it("extracts Schema.org Microdata from Rezeptwelt-style HTML and builds a complete Thermomix recipe", () => {
    const url =
      "https://www.rezeptwelt.de/suppen-rezepte/kartoffel-lauch-suppe/3g3nut5d-8b1d6-418570-cfcd2-n6ea6ivr";
    const extracted = extractStructuredRecipeFromHtml(REZEPTWELT_FIXTURE_HTML, url);

    expect(extracted.structuredSource).toBe("microdata");
    expect(extracted.imageUrl).toBe("https://cdn.example.com/suppe.jpg");
    expect(extracted.structuredRecipe).not.toBeNull();

    const parsed = parseJsonLdRecipeFallback(
      extracted.structuredRecipe!,
      url,
      extracted.imageUrl
    );

    expect(parsed.title).toBe("Kartoffel-Lauch-Suppe");
    expect(parsed.base_servings).toBe(4);
    expect(parsed.is_thermomix).toBe(true);
    expect(parsed.category).toBe("Suppe & Eintopf");
    expect(parsed.prep_time_min).toBe(30);
    expect(parsed.total_time_min).toBe(35);
    expect(parsed.source_name).toBe("rezeptwelt.de");
    expect(parsed.ingredients).toHaveLength(8);
    expect(parsed.steps).toHaveLength(4);

    const chive = parsed.ingredients.find((i) => i.name.includes("Schnittlauchröllchen"));
    expect(chive?.name).toBe("Schnittlauchröllchen");
    expect(chive?.preparation_note).toBe("zum Bestreuen");

    expect(parsed.steps[0].tm_settings?.speed).toBe("5");
    expect(parsed.steps[2].tm_settings?.speed).toBe("4-10");
    expect(parsed.steps[2].timer_seconds).toBe(10);
  });

  it("parses Thermomix speed ranges and ISO-8601 durations cleanly", () => {
    expect(parseIsoDurationMinutes("PT30M")).toBe(30);
    expect(parseIsoDurationMinutes("PT1H15M")).toBe(75);
    expect(extractThermomixFromText("10 Sek./Stufe 4-10 pürieren")).toEqual({
      tm: {
        time_sec: 10,
        temp: null,
        speed: "4-10",
        reverse: false,
        mode: null,
      },
      timerSeconds: 10,
    });
  });
});
