import { NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const NotesSchema = z.object({
  notes: z.string().trim().max(4000).nullable(),
});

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

  const parsed = NotesSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Notiz ist zu lang." }, { status: 400 });
  }

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ mode: "demo", notes: parsed.data.notes });
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase nicht verfügbar." }, { status: 500 });
    }
    const { error } = await supabase
      .from("cookbook_recipes")
      .update({ notes: parsed.data.notes || null })
      .eq("id", id);

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }
    return NextResponse.json({ mode: "supabase", notes: parsed.data.notes });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler beim Speichern der Notiz." },
      { status: 500 }
    );
  }
}
