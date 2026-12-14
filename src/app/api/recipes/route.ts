import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { SEED_RECIPES } from "@/lib/seed-recipes";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { createRecipeInSupabase, listRecipesFromSupabase } from "@/lib/recipes-repo";
import { RecipeFormSchema } from "@/lib/validation";

export async function GET() {
  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      mode: "demo",
      recipes: SEED_RECIPES,
    });
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ mode: "demo", recipes: SEED_RECIPES });
    }
    const recipes = await listRecipesFromSupabase(supabase);
    return NextResponse.json({ mode: "supabase", recipes });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler beim Laden der Rezepte." },
      { status: 500 }
    );
  }
}

export async function POST(request: Request) {
  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
  }

  const parsed = RecipeFormSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validierungsfehler", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({
      mode: "demo",
      message: "Vorschau-Modus: Rezept wird lokal im Browser gespeichert.",
      recipe: parsed.data,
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
    const created = await createRecipeInSupabase(supabase, user?.id ?? null, parsed.data);
    return NextResponse.json({ mode: "supabase", recipe: created }, { status: 201 });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler beim Speichern." },
      { status: 500 }
    );
  }
}
