import * as cheerio from "cheerio";

export interface ExtractedHtmlRecipe {
  structuredRecipe: Record<string, unknown> | null;
  structuredSource: "json-ld" | "microdata" | null;
  imageUrl: string | null;
  pageTitle: string;
}

export function findRecipeInJsonLd(node: unknown): Record<string, unknown> | null {
  if (!node) return null;
  if (Array.isArray(node)) {
    for (const item of node) {
      const found = findRecipeInJsonLd(item);
      if (found) return found;
    }
    return null;
  }
  if (typeof node === "object") {
    const record = node as Record<string, unknown>;
    const typeVal = record["@type"];
    const types = Array.isArray(typeVal) ? typeVal : [typeVal];
    if (types.some((t) => typeof t === "string" && t.toLowerCase() === "recipe")) {
      return record;
    }
    if (record["@graph"]) {
      return findRecipeInJsonLd(record["@graph"]);
    }
  }
  return null;
}

export function extractImageFromJsonLd(recipeObj: Record<string, unknown>): string | null {
  const img = recipeObj.image;
  if (typeof img === "string") return img;
  if (Array.isArray(img)) {
    for (const entry of img) {
      if (typeof entry === "string") return entry;
      if (
        entry &&
        typeof entry === "object" &&
        typeof (entry as Record<string, unknown>).url === "string"
      ) {
        return String((entry as Record<string, unknown>).url);
      }
    }
  }
  if (
    img &&
    typeof img === "object" &&
    typeof (img as Record<string, unknown>).url === "string"
  ) {
    return String((img as Record<string, unknown>).url);
  }
  return null;
}

function cleanText(raw: string): string {
  return raw.replace(/\s+/g, " ").trim();
}

export function extractRecipeFromMicrodata(
  $: cheerio.CheerioAPI
): Record<string, unknown> | null {
  const container = $("[itemtype]")
    .filter((_i, el) => /schema\.org\/recipe/i.test($(el).attr("itemtype") || ""))
    .first();

  if (container.length === 0) {
    return null;
  }

  const nameEl = container
    .find('[itemprop="name"]')
    .not('[itemtype*="HowToStep"] [itemprop="name"]')
    .first();
  const name =
    cleanText(nameEl.attr("content") || nameEl.text()) ||
    cleanText(container.find("h1").first().text()) ||
    cleanText($("h1").first().text());

  const descEl = container.find('[itemprop="description"]').first();
  const description =
    cleanText(descEl.attr("content") || descEl.text()) ||
    cleanText($('meta[name="description"]').attr("content") || "") ||
    undefined;

  const yieldEl = container.find('[itemprop="recipeYield"]').first();
  const recipeYield = cleanText(yieldEl.attr("content") || yieldEl.text()) || undefined;

  const prepEl = container.find('[itemprop="prepTime"]').first();
  const prepTime =
    cleanText(prepEl.attr("datetime") || prepEl.attr("content") || prepEl.text()) ||
    undefined;

  const totalEl = container.find('[itemprop="totalTime"]').first();
  const totalTime =
    cleanText(totalEl.attr("datetime") || totalEl.attr("content") || totalEl.text()) ||
    undefined;

  const imgEl = container.find('[itemprop="image"]').first();
  const image =
    cleanText(
      imgEl.attr("src") ||
        imgEl.attr("data-src") ||
        imgEl.attr("content") ||
        imgEl.attr("href") ||
        ""
    ) || undefined;

  const seenIngredients = new Set<string>();
  const recipeIngredient: string[] = [];
  container.find('[itemprop="recipeIngredient"], [itemprop="ingredients"]').each((_i, el) => {
    const val = cleanText($(el).attr("content") || $(el).text());
    if (val && !seenIngredients.has(val)) {
      seenIngredients.add(val);
      recipeIngredient.push(val);
    }
  });

  const recipeInstructions: Array<{ "@type": "HowToStep"; text: string }> = [];
  const instrRoot = container.find('[itemprop="recipeInstructions"]');
  if (instrRoot.length > 0) {
    const howToTextEls = instrRoot.find('[itemprop="text"]');
    if (howToTextEls.length > 0) {
      howToTextEls.each((_i, el) => {
        const text = cleanText($(el).attr("content") || $(el).text());
        if (text) {
          recipeInstructions.push({ "@type": "HowToStep", text });
        }
      });
    } else {
      const listItems = instrRoot.find("li");
      if (listItems.length > 0) {
        listItems.each((_i, el) => {
          const text = cleanText($(el).text());
          if (text) {
            recipeInstructions.push({ "@type": "HowToStep", text });
          }
        });
      } else {
        instrRoot.each((_i, el) => {
          const raw = $(el).text();
          for (const line of raw.split(/\r?\n/)) {
            const text = cleanText(line);
            if (text) {
              recipeInstructions.push({ "@type": "HowToStep", text });
            }
          }
        });
      }
    }
  }

  if (recipeIngredient.length === 0 && recipeInstructions.length === 0) {
    return null;
  }

  return {
    "@type": "Recipe",
    name: name || "Importiertes Rezept",
    ...(description ? { description } : {}),
    ...(recipeYield ? { recipeYield } : {}),
    ...(prepTime ? { prepTime } : {}),
    ...(totalTime ? { totalTime } : {}),
    ...(image ? { image } : {}),
    recipeIngredient,
    recipeInstructions,
  };
}

export function extractStructuredRecipeFromHtml(
  html: string,
  targetUrl: string
): ExtractedHtmlRecipe {
  const $ = cheerio.load(html);
  const pageTitle = cleanText($("title").text());

  let structuredRecipe: Record<string, unknown> | null = null;
  let structuredSource: "json-ld" | "microdata" | null = null;

  $('script[type="application/ld+json"]').each((_i, el) => {
    if (structuredRecipe) return;
    const content = $(el).html();
    if (!content) return;
    try {
      const json = JSON.parse(content);
      const found = findRecipeInJsonLd(json);
      if (found) {
        structuredRecipe = found;
        structuredSource = "json-ld";
      }
    } catch {
      // Ignoriere fehlerhafte JSON-LD Blöcke
    }
  });

  if (!structuredRecipe) {
    const micro = extractRecipeFromMicrodata($);
    if (micro) {
      structuredRecipe = micro;
      structuredSource = "microdata";
    }
  }

  const ogImage =
    $('meta[property="og:image"]').attr("content") ||
    $('meta[name="twitter:image"]').attr("content") ||
    null;
  const rawImage =
    (structuredRecipe ? extractImageFromJsonLd(structuredRecipe) : null) || ogImage;

  let imageUrl: string | null = null;
  if (rawImage) {
    try {
      imageUrl = new URL(rawImage, targetUrl).toString();
    } catch {
      imageUrl = null;
    }
  }

  return {
    structuredRecipe,
    structuredSource,
    imageUrl,
    pageTitle,
  };
}
