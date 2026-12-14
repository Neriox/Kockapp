import React from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { RecipeEditorForm } from "@/components/RecipeEditorForm";

export default function NewRecipePage() {
  return (
    <AppShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="space-y-2">
          <Link
            href="/"
            className="inline-flex items-center gap-2 min-h-[40px] px-3 -ml-3 rounded-xl text-sm font-semibold text-[var(--ink-secondary)] hover:text-[var(--ink-primary)] hover:bg-[var(--bg-subtle)]"
          >
            <ArrowLeft className="w-4 h-4" aria-hidden="true" />
            <span>Zurück</span>
          </Link>
          <h1 className="heading-hero font-semibold text-[var(--ink-primary)]">
            Neues Rezept anlegen
          </h1>
          <p className="text-[var(--ink-secondary)]">
            Erstelle ein eigenes Familienrezept inklusive Thermomix-Schritten und
            Skalierungsregeln.
          </p>
        </div>

        <RecipeEditorForm mode="create" />
      </div>
    </AppShell>
  );
}
