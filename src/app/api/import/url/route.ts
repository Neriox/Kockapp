import { NextResponse } from "next/server";
import * as cheerio from "cheerio";
import { z } from "zod";
import { isGeminiConfigured } from "@/lib/env";
import {
  parseJsonLdRecipeFallback,
  parsePlainTextRecipeFallback,
} from "@/lib/fallback-recipe-parser";
import { extractRecipeWithGeminiText } from "@/lib/gemini-importer";
import { archiveRemoteImageUrl, assertSafeExternalUrl } from "@/lib/image-storage";

const UrlImportSchema = z.object({
  url: z.string().trim().url("Bitte gib eine gültige Rezept-URL ein."),
});

function findRecipeInJsonLd(node: unknown): Record<string, unknown> | null {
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

function extractImageFromJsonLd(recipeObj: Record<string, unknown>): string | null {
  const img = recipeObj.image;
  if (typeof img === "string") return img;
  if (Array.isArray(img)) {
    for (const entry of img) {
      if (typeof entry === "string") return entry;
      if (entry && typeof entry === "object" && typeof (entry as Record<string, unknown>).url === "string") {
        return String((entry as Record<string, unknown>).url);
      }
    }
  }
  if (img && typeof img === "object" && typeof (img as Record<string, unknown>).url === "string") {
    return String((img as Record<string, unknown>).url);
  }
  return null;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
  }

  const parsed = UrlImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bitte gib eine gültige Web-Adresse (https://...) ein." },
      { status: 400 }
    );
  }

  let targetUrl: URL;
  try {
    targetUrl = await assertSafeExternalUrl(parsed.data.url);
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "URL nicht erlaubt." },
      { status: 400 }
    );
  }

  if (targetUrl.hostname.toLowerCase().includes("cookidoo.")) {
    return NextResponse.json(
      {
        errorCode: "AUTH_REQUIRED",
        message:
          "Cookidoo-Rezepte liegen hinter deinem Abo-Login und lassen sich nicht direkt per Link abrufen. Kopiere einfach das Rezept in Cookidoo und füge es per Klick in „Text einfügen“ ein.",
      },
      { status: 422 }
    );
  }

  try {
    const response = await fetch(targetUrl.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
        Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "de-DE,de;q=0.9,en;q=0.8",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(12000),
    });

    if (response.status === 401 || response.status === 403) {
      return NextResponse.json(
        {
          errorCode: "AUTH_REQUIRED",
          message:
            "Diese Website blockiert den automatischen Abruf oder erfordert ein Login. Kopiere einfach den Rezepttext und nutze den Tab „Text einfügen“.",
        },
        { status: 422 }
      );
    }

    if (!response.ok) {
      return NextResponse.json(
        { error: `Die Seite konnte nicht geladen werden (HTTP ${response.status}).` },
        { status: 502 }
      );
    }

    const html = await response.text();
    const $ = cheerio.load(html);

    let jsonLdRecipe: Record<string, unknown> | null = null;
    $('script[type="application/ld+json"]').each((_i, el) => {
      if (jsonLdRecipe) return;
      const content = $(el).html();
      if (!content) return;
      try {
        const json = JSON.parse(content);
        jsonLdRecipe = findRecipeInJsonLd(json);
      } catch {
        // Ignoriere fehlerhafte JSON-LD Blöcke
      }
    });

    const ogImage =
      $('meta[property="og:image"]').attr("content") ||
      $('meta[name="twitter:image"]').attr("content") ||
      null;
    const rawImage =
      (jsonLdRecipe ? extractImageFromJsonLd(jsonLdRecipe) : null) || ogImage;
    const resolvedImage = rawImage
      ? new URL(rawImage, targetUrl.toString()).toString()
      : null;

    const archivedImageUrl = resolvedImage
      ? await archiveRemoteImageUrl(resolvedImage)
      : null;

    const hostname = targetUrl.hostname.replace(/^www\./, "");

    if (!jsonLdRecipe) {
      $("script, style, nav, header, footer, aside, noscript, iframe").remove();
      const bodyText = $("body").text().replace(/\s+/g, " ").trim();

      if (
        bodyText.length < 150 ||
        (/einloggen|anmelden|passwort|abo erforderlich/i.test(bodyText) &&
          !/zutaten/i.test(bodyText))
      ) {
        return NextResponse.json(
          {
            errorCode: "AUTH_REQUIRED",
            message:
              "Auf dieser Seite wurden keine offenen Rezeptdaten gefunden (evtl. hinter Login oder Paywall). Nutze einfach „Text einfügen“.",
          },
          { status: 422 }
        );
      }

      if (isGeminiConfigured()) {
        const recipe = await extractRecipeWithGeminiText({
          rawText: `Quelle: ${hostname}\nTitel: ${$("title").text()}\n\n${bodyText.slice(0, 15000)}`,
          sourceUrl: targetUrl.toString(),
          sourceName: hostname,
          imageUrl: archivedImageUrl,
        });
        return NextResponse.json({ recipe, usedFallbackParser: false });
      }

      const fallbackRecipe = parsePlainTextRecipeFallback({
        text: `${$("title").text()}\n\n${$("main, article, body").first().text()}`,
        sourceUrl: targetUrl.toString(),
        sourceName: hostname,
        imageUrl: archivedImageUrl,
      });
      return NextResponse.json({ recipe: fallbackRecipe, usedFallbackParser: true });
    }

    if (isGeminiConfigured()) {
      const recipe = await extractRecipeWithGeminiText({
        rawText: JSON.stringify(jsonLdRecipe, null, 2),
        sourceUrl: targetUrl.toString(),
        sourceName: hostname,
        imageUrl: archivedImageUrl,
      });
      return NextResponse.json({ recipe, usedFallbackParser: false });
    }

    const fallbackRecipe = parseJsonLdRecipeFallback(
      jsonLdRecipe,
      targetUrl.toString(),
      archivedImageUrl
    );
    return NextResponse.json({ recipe: fallbackRecipe, usedFallbackParser: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `URL-Abruf fehlgeschlagen: ${err.message}`
            : "URL konnte nicht ausgelesen werden.",
      },
      { status: 500 }
    );
  }
}
