import { NextResponse } from "next/server";
import { z } from "zod";
import { isSupabaseConfigured } from "@/lib/env";
import { createSupabaseServerClient } from "@/lib/supabase/server";

const CookedSchema = z.object({
  notes: z.string().trim().max(4000).optional(),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> }
) {
  const { id } = await context.params;
  let body: unknown = {};
  try {
    body = await request.json();
  } catch {
    // Leerer Body ist erlaubt
  }

  const parsed = CookedSchema.safeParse(body);
  const quickNote = parsed.success ? parsed.data.notes : undefined;
  const nowIso = new Date().toISOString();

  if (!isSupabaseConfigured()) {
    return NextResponse.json({ mode: "demo", last_cooked_at: nowIso });
  }

  try {
    const supabase = await createSupabaseServerClient();
    if (!supabase) {
      return NextResponse.json({ error: "Supabase nicht verfügbar." }, { status: 500 });
    }
    const { data: existing, error: fetchError } = await supabase
      .from("cookbook_recipes")
      .select("cooked_count, notes")
      .eq("id", id)
      .single();

    if (fetchError || !existing) {
      return NextResponse.json({ error: "Rezept nicht gefunden." }, { status: 404 });
    }

    const nextCount = Number(existing.cooked_count ?? 0) + 1;
    const updatePayload: Record<string, unknown> = {
      cooked_count: nextCount,
      last_cooked_at: nowIso,
    };

    if (quickNote && quickNote.trim().length > 0) {
      const existingNotes = typeof existing.notes === "string" ? existing.notes.trim() : "";
      updatePayload.notes = existingNotes
        ? `${existingNotes}\n• ${quickNote.trim()}`
        : quickNote.trim();
    }

    const { error: updateError } = await supabase
      .from("cookbook_recipes")
      .update(updatePayload)
      .eq("id", id);

    if (updateError) {
      return NextResponse.json({ error: updateError.message }, { status: 500 });
    }

    return NextResponse.json({
      mode: "supabase",
      cooked_count: nextCount,
      last_cooked_at: nowIso,
      notes: updatePayload.notes ?? existing.notes ?? null,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Fehler beim Markieren als gekocht." },
      { status: 500 }
    );
  }
}
