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
import { extractStructuredRecipeFromHtml } from "@/lib/recipe-html-extractor";

export const maxDuration = 60;

const UrlImportSchema = z.object({
  url: z.string().trim().url("Bitte gib eine gültige Rezept-URL ein."),
});

const GEMINI_FALLBACK_NOTICE =
  "Die KI war gerade stark ausgelastet – das Rezept wurde direkt aus den strukturierten Seitendaten übernommen. Bitte kurz prüfen!";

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
    const {
      structuredRecipe,
      imageUrl: resolvedImage,
      pageTitle,
    } = extractStructuredRecipeFromHtml(html, targetUrl.toString());

    const archiveImagePromise = resolvedImage
      ? archiveRemoteImageUrl(resolvedImage)
      : Promise.resolve(null);

    const hostname = targetUrl.hostname.replace(/^www\./, "");

    if (!structuredRecipe) {
      const $ = cheerio.load(html);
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

      const fallbackRawText = `${pageTitle || hostname}\n\n${$("main, article, body").first().text()}`;

      if (isGeminiConfigured()) {
        try {
          const [archivedImageUrl, recipe] = await Promise.all([
            archiveImagePromise,
            extractRecipeWithGeminiText({
              rawText: `Quelle: ${hostname}\nTitel: ${pageTitle}\n\n${bodyText.slice(0, 15000)}`,
              sourceUrl: targetUrl.toString(),
              sourceName: hostname,
              imageUrl: null,
            }),
          ]);
          return NextResponse.json({
            recipe: { ...recipe, image_url: archivedImageUrl },
            usedFallbackParser: false,
          });
        } catch {
          const archivedImageUrl = await archiveImagePromise;
          const fallbackRecipe = parsePlainTextRecipeFallback({
            text: fallbackRawText,
            sourceUrl: targetUrl.toString(),
            sourceName: hostname,
            imageUrl: archivedImageUrl,
          });
          return NextResponse.json({
            recipe: fallbackRecipe,
            usedFallbackParser: true,
            fallbackNotice: GEMINI_FALLBACK_NOTICE,
          });
        }
      }

      const archivedImageUrl = await archiveImagePromise;
      const fallbackRecipe = parsePlainTextRecipeFallback({
        text: fallbackRawText,
        sourceUrl: targetUrl.toString(),
        sourceName: hostname,
        imageUrl: archivedImageUrl,
      });
      return NextResponse.json({ recipe: fallbackRecipe, usedFallbackParser: true });
    }

    if (isGeminiConfigured()) {
      try {
        const [archivedImageUrl, recipe] = await Promise.all([
          archiveImagePromise,
          extractRecipeWithGeminiText({
            rawText: JSON.stringify(structuredRecipe, null, 2),
            sourceUrl: targetUrl.toString(),
            sourceName: hostname,
            imageUrl: null,
          }),
        ]);
        return NextResponse.json({
          recipe: { ...recipe, image_url: archivedImageUrl },
          usedFallbackParser: false,
        });
      } catch {
        const archivedImageUrl = await archiveImagePromise;
        const fallbackRecipe = parseJsonLdRecipeFallback(
          structuredRecipe,
          targetUrl.toString(),
          archivedImageUrl
        );
        return NextResponse.json({
          recipe: fallbackRecipe,
          usedFallbackParser: true,
          fallbackNotice: GEMINI_FALLBACK_NOTICE,
        });
      }
    }

    const archivedImageUrl = await archiveImagePromise;
    const fallbackRecipe = parseJsonLdRecipeFallback(
      structuredRecipe,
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
