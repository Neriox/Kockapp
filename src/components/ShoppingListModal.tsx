"use client";

import React, { useState } from "react";
import { CheckSquare, Square, Send } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { useCookbook } from "@/components/CookbookProvider";
import { useToast } from "@/components/ToastProvider";
import type { ScaledIngredient } from "@/lib/scaling";
import type { ShoppingTransferItem } from "@/lib/familyos-sync";

interface ShoppingListModalProps {
  open: boolean;
  onClose: () => void;
  recipeTitle: string;
  targetServings: number;
  scaledIngredients: ScaledIngredient[];
}

interface EditableTransferRow {
  ingredientId: string;
  name: string;
  normalizedName: string;
  unit: string;
  amountText: string;
  checked: boolean;
  isToTaste: boolean;
}

export function ShoppingListModal({
  open,
  onClose,
  recipeTitle,
  targetServings,
  scaledIngredients,
}: ShoppingListModalProps) {
  const { sendToFamilyOs } = useCookbook();
  const { showToast } = useToast();
  const [prevOpen, setPrevOpen] = useState(false);
  const [rows, setRows] = useState<EditableTransferRow[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // WICHTIG: Beim Öffnen starten ALLE Checkboxen bewusst UNGEHAKT!
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setErrorMsg(null);
      setRows(
        scaledIngredients
          .filter((s) => s.ingredient.scaling_type !== "fixed")
          .map((s) => ({
            ingredientId: s.ingredient.id,
            name: s.ingredient.name,
            normalizedName: s.ingredient.normalized_name,
            unit: s.unit,
            amountText:
              s.amount !== null ? String(s.amount).replace(".", ",") : "",
            checked: false,
            isToTaste: s.ingredient.scaling_type === "to_taste" || s.amount === null,
          }))
      );
    }
  }

  const selectedCount = rows.filter((r) => r.checked).length;
  const allChecked = rows.length > 0 && selectedCount === rows.length;

  function toggleRow(ingredientId: string) {
    setRows((prev) =>
      prev.map((row) =>
        row.ingredientId === ingredientId ? { ...row, checked: !row.checked } : row
      )
    );
  }

  function updateAmountText(ingredientId: string, value: string) {
    setRows((prev) =>
      prev.map((row) =>
        row.ingredientId === ingredientId ? { ...row, amountText: value } : row
      )
    );
  }

  function toggleAll() {
    const nextState = !allChecked;
    setRows((prev) => prev.map((row) => ({ ...row, checked: nextState })));
  }

  async function handleSubmit() {
    const chosen = rows.filter((r) => r.checked);
    if (chosen.length === 0) {
      setErrorMsg("Bitte hake mindestens eine Zutat an, die du kaufen musst.");
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const payload: ShoppingTransferItem[] = chosen.map((row) => {
        const numeric = row.amountText.trim()
          ? Number(row.amountText.trim().replace(",", "."))
          : null;
        return {
          name: row.name,
          normalizedName: row.normalizedName,
          amount: numeric !== null && Number.isFinite(numeric) ? numeric : null,
          unit: row.unit,
        };
      });

      const { addedCount, updatedCount } = await sendToFamilyOs(payload, recipeTitle);
      const parts: string[] = [];
      if (addedCount > 0) {
        parts.push(
          `${addedCount} ${addedCount === 1 ? "Zutat" : "Zutaten"} hinzugefügt`
        );
      }
      if (updatedCount > 0) {
        parts.push(
          `${updatedCount} bestehende ${updatedCount === 1 ? "Menge" : "Mengen"} aktualisiert`
        );
      }
      showToast(
        parts.length > 0 ? parts.join(", ") : "An FamilyOS übertragen",
        "success"
      );
      onClose();
    } catch (err) {
      setErrorMsg(
        err instanceof Error
          ? err.message
          : "Übertragung an FamilyOS fehlgeschlagen."
      );
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="shopping-modal-title"
      title="Auf Einkaufsliste (FamilyOS)"
      subtitle={`${recipeTitle} · für ${targetServings} Personen`}
      variant="sheet"
      footer={
        <div className="space-y-2">
          {errorMsg && (
            <p role="alert" className="text-xs font-medium text-[var(--danger-red)]">
              {errorMsg}
            </p>
          )}
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[48px] px-4 rounded-2xl border border-[var(--border-warm)] bg-white text-sm font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              Abbrechen
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting || selectedCount === 0}
              className="flex-1 min-h-[48px] px-5 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] disabled:opacity-50 text-white text-sm sm:text-base font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Send className="w-4 h-4" aria-hidden="true" />
              <span>
                {submitting
                  ? "Wird übertragen…"
                  : `${selectedCount} ${
                      selectedCount === 1 ? "Zutat" : "Zutaten"
                    } an FamilyOS senden`}
              </span>
            </button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2 pb-2 border-b border-[var(--border-warm)]">
          <p className="text-xs sm:text-sm text-[var(--ink-secondary)]">
            Hake nur an, was euch noch fehlt. Gleiche Zutaten auf der FamilyOS-Liste
            werden automatisch addiert.
          </p>
          <button
            type="button"
            onClick={toggleAll}
            className="shrink-0 min-h-[36px] px-3 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-canvas)] text-xs font-semibold text-[var(--ink-primary)] flex items-center gap-1.5 cursor-pointer"
          >
            {allChecked ? (
              <>
                <Square className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Keine</span>
              </>
            ) : (
              <>
                <CheckSquare className="w-3.5 h-3.5 text-[var(--brand-terracotta)]" aria-hidden="true" />
                <span>Alle auswählen</span>
              </>
            )}
          </button>
        </div>

        <div className="space-y-2">
          {rows.map((row) => {
            const cbId = `transfer-cb-${row.ingredientId}`;
            const amtId = `transfer-amt-${row.ingredientId}`;
            return (
              <div
                key={row.ingredientId}
                className={`flex items-center gap-3 p-3 rounded-2xl border transition-colors ${
                  row.checked
                    ? "bg-[var(--brand-terracotta-soft)]/55 border-[var(--brand-terracotta)]/40"
                    : "bg-[var(--bg-canvas)]/60 border-[var(--border-warm)]"
                }`}
              >
                <label
                  htmlFor={cbId}
                  className="flex items-center gap-3 flex-1 min-h-[40px] cursor-pointer"
                >
                  <input
                    id={cbId}
                    type="checkbox"
                    checked={row.checked}
                    onChange={() => toggleRow(row.ingredientId)}
                    className="brand-checkbox w-5 h-5 shrink-0 rounded cursor-pointer"
                  />
                  <span className="text-sm sm:text-base font-medium text-[var(--ink-primary)]">
                    {row.name}
                  </span>
                </label>

                {!row.isToTaste && (
                  <div className="flex items-center gap-1.5 shrink-0">
                    <label htmlFor={amtId} className="visually-hidden">
                      Menge für {row.name}
                    </label>
                    <input
                      id={amtId}
                      type="text"
                      inputMode="decimal"
                      value={row.amountText}
                      onChange={(e) =>
                        updateAmountText(row.ingredientId, e.target.value)
                      }
                      className="w-16 min-h-[38px] px-2 rounded-xl border border-[var(--border-warm)] bg-white text-right text-sm font-semibold tabular-nums"
                    />
                    <span className="text-xs sm:text-sm font-medium text-[var(--ink-secondary)] min-w-[2.2rem]">
                      {row.unit || "Stk."}
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </ModalDialog>
  );
}
