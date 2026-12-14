# Unser Kochbuch – Privates Familien-Kochbuch (PWA)

Eine mobile-first Web-App (installierbar als PWA für Smartphone & Desktop) für zwei Personen mit einheitlichem Rezeptformat, deterministischer Thermomix- & Portions-Skalierung, ablenkungsfreiem Kochmodus und direkter **FamilyOS**-Einkaufslisten-Integration über Supabase.

## Features

- **Dreigleisiger KI-Rezept-Importer (`/import`):**
  1. **Per Link (URL):** Liest strukturierte JSON-LD-Rezepte (`@type: "Recipe"`) und freie Kochblogs aus und sichert Rezeptfotos automatisch im Supabase-Storage-Bucket `cookbook-images`. Erkennt Login-geschützte Seiten (z. B. Cookidoo) mit direktem 1-Klick-Wechsel zu *Text einfügen*.
  2. **Per Text (Copy & Paste):** Wandelt kopierte Rezepte aus Cookidoo, PDFs oder WhatsApp mit Gemini Structured JSON Output (`gemini-4-hydrogen`) ins einheitliche Format um.
  3. **Per Foto / Screenshot:** Multi-Foto-Auslesung (bis zu 5 Seiten gleichzeitig) per Gemini Vision inkl. Erkennung von Thermomix-Symbolen.
- **Deterministische Skalierungs-Engine (`src/lib/scaling.ts`):**
  - Schnellwahl **2 | 4 | 6 | 8 | 10 Personen** + `–`/`+`.
  - Küchentaugliche Rundung für Gewichte/Volumen (inkl. `g` → `kg` und `ml` → `l`), Stückzahl-Schutz (nie `0` Eier), Mindestmengen für Gewürze/Öl sowie schrittbezogene Teilmengen (`fraction`).
  - **Mixtopf-Überlauf-Warnung** ab > 2,0 l oder ≥ 8 Portionen bei Thermomix-Rezepten.
- **Mobile-First Kochmodus (`/recipes/[id]/cook`):**
  - Screen Wake Lock (`Display bleibt an`), schrittbezogene skalierte Zutaten direkt im Schritt, visuelle Thermomix-Badges, parallele klickbare Live-Timer mit Signalton, Swipe-Navigation und `localStorage`-Fortschrittsspeicherung.
- **FamilyOS-Einkaufslisten-Sync (`src/lib/familyos-sync.ts`):**
  - Alle Zutaten starten **ungehakt** – du wählst nur aus, was fehlt.
  - Intelligente Dubletten- & Mengen-Zusammenführung gegen offene FamilyOS-Einträge (z. B. `500 g Kartoffeln` + `500 g Kartoffeln` → `1 kg Kartoffeln`).
- **Suche & Kühlschrank-Modus:** Volltextsuche, 1-Klick-Filter (`Thermomix`, `Ohne TM`, `Favoriten`, `Kind-tauglich`, `Schnell <30 Min.`), Kategorie-Filter und Zutaten-Suche (*„Was habe ich im Kühlschrank?“*).

## Einrichtung für Live-Betrieb mit FamilyOS & Gemini

1. **Abhängigkeiten installieren:**
   ```bash
   npm install
   ```
2. **Supabase-Migration ausführen:**
   Öffne im bestehenden FamilyOS-Supabase-Projekt den **SQL Editor** und führe [`supabase/migrations/001_cookbook_schema.sql`](supabase/migrations/001_cookbook_schema.sql) aus. Alle neuen Tabellen nutzen das Präfix `cookbook_`.
   Trage danach eure beiden Google-E-Mail-Adressen in `public.cookbook_allowed_emails` ein.
3. **Umgebungsvariablen anlegen:**
   Kopiere `.env.example` nach `.env.local` und trage `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GEMINI_API_KEY`, `ALLOWED_FAMILY_EMAILS` und ggf. die FamilyOS-Tabellenspalten ein (`src/lib/familyos-config.ts`).
   > *Ohne gesetzte Supabase-Variablen startet die App automatisch im lokalen Vorschau-Modus mit Beispieldaten im Browser (`localStorage`).*
4. **Tests & Start:**
   ```bash
   npm test
   npm run dev
   ```
