import { NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { FAMILYOS_SHOPPING_CATEGORIES } from "@/lib/familyos-config";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import {
  fetchOpenFamilyOsItems,
  syncToFamilyOsSupabase,
} from "@/lib/familyos-sync";

const TransferSchema = z.object({
  recipeTitle: z.string().trim().max(200).optional(),
  items: z
    .array(
      z.object({
        name: z.string().trim().min(1).max(200),
        normalizedName: z.string().trim().max(160).optional(),
        amount: z.number().min(0).nullable(),
        unit: z.string().trim().max(40).default(""),
        shoppingCategory: z.enum(FAMILYOS_SHOPPING_CATEGORIES).nullable().optional(),
      })
    )
    .min(1, "Bitte wähle mindestens eine Zutat aus."),
});

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      mode: "demo",
      items: [],
    });
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ mode: "demo", items: [] });
    }
    const { items } = await fetchOpenFamilyOsItems(supabase);
    return NextResponse.json({ mode: "supabase", items });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler beim Laden der Einkaufsliste." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
  }

  const parsed = TransferSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Bitte wähle mindestens eine gültige Zutat aus." },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      mode: "demo",
      message: "Vorschau-Modus: Übertragung wird lokal in der Demo-Einkaufsliste zusammengeführt.",
    });
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase nicht verfügbar." }, { status: 500 });
    }
    const {
      data: { user },
    } = await supabase.auth.getUser();

    const result = await syncToFamilyOsSupabase(
      supabase,
      user?.id ?? null,
      parsed.data.items,
      parsed.data.recipeTitle
    );

    return NextResponse.json({
      mode: "supabase",
      ...result,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Übertragung an FamilyOS fehlgeschlagen." },
      { status: 500 }
    );
  }
}
