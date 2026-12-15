import { NextResponse } from "next/server";
import { z } from "zod";
import { isGeminiConfigured } from "@/lib/env";
import { parsePlainTextRecipeFallback } from "@/lib/fallback-recipe-parser";
import { extractRecipeWithGeminiText } from "@/lib/gemini-importer";
import { uploadImageBufferToStorage } from "@/lib/image-storage";

export const maxDuration = 60;

const TextImportSchema = z.object({
  text: z.string().trim().min(15, "Bitte füge einen Rezepttext ein.").max(30000),
  sourceUrl: z.string().trim().max(1000).nullable().optional(),
  sourceName: z.string().trim().max(120).nullable().optional(),
  imageDataUrl: z.string().nullable().optional(),
});

async function persistOptionalDataUrl(dataUrl: string | null | undefined): Promise<string | null> {
  if (!dataUrl || !dataUrl.startsWith("data:image/")) return null;
  const match = dataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,(.+)$/);
  if (!match) return null;
  const mimeType = match[1];
  const buffer = Buffer.from(match[2], "base64");
  return (await uploadImageBufferToStorage(buffer, mimeType)) ?? dataUrl;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
  }

  const parsed = TextImportSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bitte füge einen vollständigen Rezepttext ein (mind. 15 Zeichen)." },
      { status: 400 }
    );
  }

  try {
    const storedImage = await persistOptionalDataUrl(parsed.data.imageDataUrl);

    if (isGeminiConfigured()) {
      try {
        const recipe = await extractRecipeWithGeminiText({
          rawText: parsed.data.text,
          sourceUrl: parsed.data.sourceUrl ?? null,
          sourceName: parsed.data.sourceName ?? null,
          imageUrl: storedImage,
        });
        return NextResponse.json({ recipe, usedFallbackParser: false });
      } catch {
        const fallbackRecipe = parsePlainTextRecipeFallback({
          text: parsed.data.text,
          sourceUrl: parsed.data.sourceUrl ?? null,
          sourceName: parsed.data.sourceName ?? null,
          imageUrl: storedImage,
        });
        return NextResponse.json({
          recipe: fallbackRecipe,
          usedFallbackParser: true,
          fallbackNotice:
            "Die KI war gerade stark ausgelastet – dein Text wurde direkt strukturiert übernommen. Bitte kurz prüfen!",
        });
      }
    }

    const fallbackRecipe = parsePlainTextRecipeFallback({
      text: parsed.data.text,
      sourceUrl: parsed.data.sourceUrl ?? null,
      sourceName: parsed.data.sourceName ?? null,
      imageUrl: storedImage,
    });
    return NextResponse.json({ recipe: fallbackRecipe, usedFallbackParser: true });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Text konnte nicht verarbeitet werden: ${err.message}`
            : "Fehler beim Verarbeiten des Rezepttextes.",
      },
      { status: 500 }
    );
  }
}
