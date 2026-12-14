import { NextResponse } from "next/server";
import { uploadImageBufferToStorage } from "@/lib/image-storage";

const ALLOWED_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/heic",
  "image/heif",
]);

export async function POST(request: Request) {
  try {
    const formData = await request.formData();
    const file = formData.get("file");
    if (!(file instanceof File)) {
      return NextResponse.json({ error: "Keine Bilddatei hochgeladen." }, { status: 400 });
    }

    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      return NextResponse.json(
        { error: "Bitte lade ein gültiges Bild (JPG, PNG oder WebP) hoch." },
        { status: 400 }
      );
    }

    if (file.size > 8 * 1024 * 1024) {
      return NextResponse.json(
        { error: "Das Bild darf maximal 8 MB groß sein." },
        { status: 400 }
      );
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    const url = await uploadImageBufferToStorage(buffer, file.type || "image/jpeg");

    if (!url) {
      return NextResponse.json(
        { error: "Bild konnte nicht gespeichert werden (max. 2 MB im Vorschau-Modus)." },
        { status: 500 }
      );
    }

    return NextResponse.json({ url });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Upload fehlgeschlagen." },
      { status: 500 }
    );
  }
}
