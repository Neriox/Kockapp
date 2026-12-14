/**
 * Zentrale Konfiguration für die Anbindung an die bestehende FamilyOS-Einkaufsliste
 * in derselben Supabase-Instanz (abgeglichen mit `Neriox/familyos`).
 *
 * FamilyOS Schema:
 *   - lists: `id`, `name` ('Einkaufsliste'), `list_type` ('shopping'), `is_shared` (true), `is_pinned` (true)
 *   - tasks: `id`, `list_id`, `title`, `notes`, `completed`, `assigned_to`, `shopping_category`, `created_by`
 */
export const FAMILYOS_SHOPPING_CATEGORIES = [
  "Obst & Gemüse",
  "Kühlregal",
  "Backwaren",
  "Vorrat",
  "Getränke",
  "Haushalt",
  "Drogerie",
  "Sonstiges",
] as const;

export type FamilyOsShoppingCategory = (typeof FAMILYOS_SHOPPING_CATEGORIES)[number];

export interface FamilyOsConfig {
  /** Tabellenname für die Einkaufslisten-Einträge in FamilyOS */
  shoppingTable: string;
  /** Listen-Tabelle in FamilyOS, um die geteilte Einkaufsliste zu finden */
  listsTable: string;
  /** Optionale feste UUID der Einkaufsliste (überschreibt die automatische Suche) */
  shoppingListId: string;
  /** Erwarteter list_type in FamilyOS (`shopping`) */
  shoppingListType: string;
  /** Fallback-Listenname in FamilyOS (`Einkaufsliste`) */
  shoppingListName: string;
  columns: {
    id: string;
    title: string;
    completed: string;
    listId: string;
    createdBy: string;
    shoppingCategory: string;
    notes: string;
    assignedTo: string;
  };
}

export const familyOsConfig: FamilyOsConfig = {
  shoppingTable: process.env.FAMILYOS_SHOPPING_TABLE?.trim() || "tasks",
  listsTable: process.env.FAMILYOS_LISTS_TABLE?.trim() || "lists",
  shoppingListId: process.env.FAMILYOS_SHOPPING_LIST_ID?.trim() || "",
  shoppingListType: process.env.FAMILYOS_SHOPPING_LIST_TYPE?.trim() || "shopping",
  shoppingListName: process.env.FAMILYOS_SHOPPING_LIST_NAME?.trim() || "Einkaufsliste",
  columns: {
    id: process.env.FAMILYOS_COL_ID?.trim() || "id",
    title: process.env.FAMILYOS_COL_TITLE?.trim() || "title",
    completed: process.env.FAMILYOS_COL_COMPLETED?.trim() || "completed",
    listId: process.env.FAMILYOS_COL_LIST_ID?.trim() || "list_id",
    createdBy: process.env.FAMILYOS_COL_CREATED_BY?.trim() || "created_by",
    shoppingCategory:
      process.env.FAMILYOS_COL_SHOPPING_CATEGORY?.trim() || "shopping_category",
    notes: process.env.FAMILYOS_COL_NOTES?.trim() || "notes",
    assignedTo: process.env.FAMILYOS_COL_ASSIGNED_TO?.trim() || "assigned_to",
  },
};
