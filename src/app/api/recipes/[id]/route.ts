import { NextResponse } from "next/server";
import { isSupabaseConfigured } from "@/lib/env";
import { SEED_RECIPES } from "@/lib/seed-recipes";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getRecipeByIdFromSupabase, updateRecipeInSupabase } from "@/lib/recipes-repo";
import { PatchRecipeMetaSchema, RecipeFormSchema } from "@/lib/validation";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isSupabaseConfigured()) {
    const found = SEED_RECIPES.find((r) => r.id === id) ?? null;
    if (!found) {
      return NextResponse.json({ error: "Rezept nicht gefunden." }, { status: 404 });
    }
    return NextResponse.json({ mode: "demo", recipe: found });
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase nicht verfügbar." }, { status: 500 });
    }
    const recipe = await getRecipeByIdFromSupabase(supabase, id);
    if (!recipe) {
      return NextResponse.json({ error: "Rezept nicht gefunden." }, { status: 404 });
    }
    return NextResponse.json({ mode: "supabase", recipe });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler beim Laden." },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
  }

  const parsed = RecipeFormSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Validierungsfehler", details: parsed.error.flatten() },
      { status: 400 }
    );
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ mode: "demo", recipe: { id, ...parsed.data } });
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase nicht verfügbar." }, { status: 500 });
    }
    const updated = await updateRecipeInSupabase(supabase, id, parsed.data);
    return NextResponse.json({ mode: "supabase", recipe: updated });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler beim Aktualisieren." },
      { status: 500 }
    );
  }
}

export async function PATCH(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Ungültiger JSON-Body." }, { status: 400 });
  }

  const parsed = PatchRecipeMetaSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Ungültige Felder." }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ mode: "demo", ok: true });
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase nicht verfügbar." }, { status: 500 });
    }
    const { data, error } = await supabase
      .from("cookbook_recipes")
      .update(parsed.data)
      .eq("id", id)
      .select("*")
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ mode: "supabase", recipe: data });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler beim Aktualisieren." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  if (!isSupabaseConfigured()) {
    return NextResponse.json({ mode: "demo", deleted: true });
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase nicht verfügbar." }, { status: 500 });
    }
    const { error } = await supabase.from("cookbook_recipes").delete().eq("id", id);
    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ mode: "supabase", deleted: true });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler beim Löschen." },
      { status: 500 }
    );
  }
}
