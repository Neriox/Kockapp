"use client";

import React, { useEffect, useState } from "react";
import { ShoppingCart, Trash2, RefreshCw } from "lucide-react";
import { ModalDialog } from "@/components/ModalDialog";
import { useCookbook } from "@/components/CookbookProvider";
import type { FamilyOsOpenItem } from "@/types/cookbook";

interface DemoShoppingListDrawerProps {
  open: boolean;
  onClose: () => void;
}

export function DemoShoppingListDrawer({
  open,
  onClose,
}: DemoShoppingListDrawerProps) {
  const {
    mode,
    demoShoppingList,
    toggleDemoShoppingItem,
    clearCompletedDemoShopping,
  } = useCookbook();

  const [liveItems, setLiveItems] = useState<FamilyOsOpenItem[]>([]);
  const [loadingLive, setLoadingLive] = useState(false);

  useEffect(() => {
    if (!open || mode !== "supabase") return;
    let active = true;
    void Promise.resolve().then(async () => {
      if (!active) return;
      setLoadingLive(true);
      try {
        const res = await fetch("/api/familyos/shopping-list", { cache: "no-store" });
        const data = await res.json();
        if (active && Array.isArray(data.items)) {
          setLiveItems(data.items);
        }
      } catch {
        // ignore
      } finally {
        if (active) setLoadingLive(false);
      }
    });
    return () => {
      active = false;
    };
  }, [open, mode]);

  const items = mode === "supabase" ? liveItems : demoShoppingList;
  const openCount = items.filter((i) => !i.completed).length;

  return (
    <ModalDialog
      open={open}
      onClose={onClose}
      titleId="familyos-drawer-title"
      title="FamilyOS Einkaufsliste"
      subtitle={
        mode === "supabase"
          ? "Live aus eurer gemeinsamen FamilyOS-Datenbank"
          : "Vorschau-Ansicht mit aktiver Mengen-Zusammenführung"
      }
      variant="sheet"
      footer={
        mode === "demo" && items.some((i) => i.completed) ? (
          <button
            type="button"
            onClick={clearCompletedDemoShopping}
            className="w-full min-h-[44px] rounded-xl border border-[var(--border-warm)] bg-white hover:bg-[var(--bg-subtle)] text-sm font-medium text-[var(--ink-primary)] flex items-center justify-center gap-2 cursor-pointer"
          >
            <Trash2 className="w-4 h-4" aria-hidden="true" />
            <span>Erledigte Einträge entfernen</span>
          </button>
        ) : (
          <button
            type="button"
            onClick={onClose}
            className="w-full min-h-[44px] rounded-xl bg-[var(--ink-primary)] text-white text-sm font-semibold cursor-pointer"
          >
            Schließen
          </button>
        )
      }
    >
      {loadingLive ? (
        <div className="py-10 flex items-center justify-center gap-2 text-[var(--ink-secondary)]">
          <RefreshCw className="w-5 h-5 animate-spin" aria-hidden="true" />
          <span>Einkaufsliste wird geladen…</span>
        </div>
      ) : items.length === 0 ? (
        <div className="py-10 text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-[var(--bg-subtle)] text-[var(--ink-secondary)] flex items-center justify-center">
            <ShoppingCart className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="font-medium text-[var(--ink-primary)]">
            Noch keine offenen Einträge
          </p>
          <p className="text-sm text-[var(--ink-secondary)]">
            Öffne ein Rezept und tippe auf „Auf Einkaufsliste (FamilyOS)“, um fehlende
            Zutaten zu übertragen.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="text-xs font-semibold uppercase tracking-wider text-[var(--ink-secondary)]">
            Offen ({openCount})
          </div>
          <div className="divide-y divide-[var(--border-warm)] rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50 overflow-hidden">
            {items.map((item) => {
              const checkboxId = `familyos-item-${item.id}`;
              return (
                <label
                  key={item.id}
                  htmlFor={checkboxId}
                  className="flex items-center gap-3 px-4 py-3 min-h-[48px] hover:bg-white transition-colors cursor-pointer"
                >
                  {mode === "demo" ? (
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={Boolean(item.completed)}
                      onChange={() => toggleDemoShoppingItem(item.id)}
                      className="brand-checkbox w-5 h-5 shrink-0 rounded cursor-pointer"
                    />
                  ) : (
                    <span
                      className="w-2.5 h-2.5 rounded-full bg-[var(--brand-terracotta)] shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  <div className="flex-1 min-w-0">
                    <span
                      className={`block text-base ${
                        item.completed
                          ? "line-through text-[var(--ink-secondary)]"
                          : "text-[var(--ink-primary)] font-medium"
                      }`}
                    >
                      {item.title}
                    </span>
                    {item.notes && (
                      <span className="block text-xs text-[var(--ink-secondary)] truncate">
                        {item.notes}
                      </span>
                    )}
                  </div>
                  {item.shopping_category && (
                    <span className="shrink-0 px-2.5 py-0.5 rounded-full text-[11px] font-semibold bg-[var(--tm-sage-soft)] text-[var(--tm-sage)] border border-[#2E6F4E]/20">
                      {item.shopping_category}
                    </span>
                  )}
                </label>
              );
            })}
          </div>
        </div>
      )}
    </ModalDialog>
  );
}
