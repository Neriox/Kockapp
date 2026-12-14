import React from "react";
import { AppShell } from "@/components/AppShell";
import { ImportWizard } from "@/components/ImportWizard";

export default function ImportPage() {
  return (
    <AppShell>
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div>
          <h1 className="heading-hero font-semibold text-[var(--ink-primary)]">
            Rezept importieren
          </h1>
          <p className="text-[var(--ink-secondary)] mt-1 text-base">
            Aus Web-Links, kopiertem Cookidoo-Text oder abfotografierten Buchseiten –
            alles landet in eurem einheitlichen Familien-Format.
          </p>
        </div>

        <ImportWizard />
      </div>
    </AppShell>
  );
}
