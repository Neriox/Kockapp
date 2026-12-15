import { NextResponse } from "next/server";
import { isGeminiConfigured } from "@/lib/env";
import { extractRecipeWithGeminiImages } from "@/lib/gemini-importer";
import { uploadImageBufferToStorage } from "@/lib/image-storage";

export const maxDuration = 60;

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export async function POST(request: Request) {
  if (!isGeminiConfigured()) {
    return NextResponse.json(
      {
        errorCode: "GEMINI_MISSING",
        error:
          "Für die Foto-/Screenshot-Erkennung wird ein konfigurierter GEMINI_API_KEY in .env.local benötigt. Bis dahin kannst du Rezepte jederzeit über „Text einfügen“ oder „Per Link“ importieren.",
      },
      { status: 400 }
    );
  }

  try {
    const formData = await request.formData();
    const files = formData
      .getAll("images")
      .filter((entry): entry is File => entry instanceof File);

    if (files.length === 0) {
      return NextResponse.json(
        { error: "Bitte wähle mindestens ein Foto oder einen Screenshot aus." },
        { status: 400 }
      );
    }

    if (files.length > 5) {
      return NextResponse.json(
        { error: "Es können maximal 5 Seiten pro Import ausgelesen werden." },
        { status: 400 }
      );
    }

    const hintText = String(formData.get("hint") ?? "");
    const images: Array<{ base64: string; mimeType: string; buffer: Buffer }> = [];

    for (const file of files) {
      const mime = (file.type || "image/jpeg").toLowerCase();
      if (!ALLOWED_IMAGE_TYPES.has(mime)) {
        return NextResponse.json(
          { error: `Nicht unterstütztes Bildformat: ${file.type || file.name}` },
          { status: 400 }
        );
      }
      if (file.size > 10 * 1024 * 1024) {
        return NextResponse.json(
          { error: `Bild ${file.name} ist größer als 10 MB.` },
          { status: 400 }
        );
      }
      const buffer = Buffer.from(await file.arrayBuffer());
      images.push({
        base64: buffer.toString("base64"),
        mimeType: mime === "image/jpg" ? "image/jpeg" : mime,
        buffer,
      });
    }

    const storedHeroUrl = await uploadImageBufferToStorage(
      images[0].buffer,
      images[0].mimeType
    );

    const recipe = await extractRecipeWithGeminiImages({
      images: images.map(({ base64, mimeType }) => ({ base64, mimeType })),
      hintText,
      imageUrl: storedHeroUrl,
    });

    return NextResponse.json({ recipe, usedFallbackParser: false });
  } catch (err) {
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? `Foto-Auslesung fehlgeschlagen: ${err.message}`
            : "Fotos konnten nicht ausgelesen werden.",
      },
      { status: 500 }
    );
  }
}
