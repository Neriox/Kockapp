/**
 * Zentrale Konfiguration für die Anbindung an die bestehende FamilyOS-Einkaufsliste
 * in derselben Supabase-Instanz.
 *
 * Um das exakte Schema eurer FamilyOS-Tabellen auszulesen, einmal im Supabase SQL-Editor ausführen:
 *
 *   SELECT table_name, column_name, data_type, is_nullable
 *   FROM information_schema.columns
 *   WHERE table_schema = 'public'
 *     AND table_name IN ('lists', 'tasks', 'folders', 'shopping_items')
 *   ORDER BY table_name, ordinal_position;
 *
 * Anschließend können die Werte unten oder über Umgebungsvariablen (.env.local) angepasst werden.
 */
export interface FamilyOsConfig {
  /** Tabellenname für die Einkaufslisten-Einträge in FamilyOS (z. B. "tasks" oder "shopping_items") */
  shoppingTable: string;
  /** Optionale Listen-Tabelle in FamilyOS (z. B. "lists"), um die Einkaufsliste über den Namen zu finden */
  listsTable: string;
  /** Feste UUID der Einkaufsliste in FamilyOS (falls bekannt, überschreibt die Namenssuche) */
  shoppingListId: string;
  /** Name der Ziel-Liste in FamilyOS, falls keine feste ID gesetzt ist */
  shoppingListName: string;
  columns: {
    id: string;
    title: string;
    completed: string;
    listId: string;
    createdBy: string;
  };
}

export const familyOsConfig: FamilyOsConfig = {
  shoppingTable: process.env.FAMILYOS_SHOPPING_TABLE?.trim() || "tasks",
  listsTable: process.env.FAMILYOS_LISTS_TABLE?.trim() || "lists",
  shoppingListId: process.env.FAMILYOS_SHOPPING_LIST_ID?.trim() || "",
  shoppingListName: process.env.FAMILYOS_SHOPPING_LIST_NAME?.trim() || "Einkaufsliste",
  columns: {
    id: process.env.FAMILYOS_COL_ID?.trim() || "id",
    title: process.env.FAMILYOS_COL_TITLE?.trim() || "title",
    completed: process.env.FAMILYOS_COL_COMPLETED?.trim() || "completed",
    listId: process.env.FAMILYOS_COL_LIST_ID?.trim() || "list_id",
    createdBy: process.env.FAMILYOS_COL_CREATED_BY?.trim() || "created_by",
  },
};
