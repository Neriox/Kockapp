# Unser Kochbuch – Privates Familien-Kochbuch (PWA)

Eine mobile-first Web-App (installierbar als PWA für Smartphone & Desktop) für Sascha & Nicole mit einheitlichem Rezeptformat, deterministischer Thermomix- & Portions-Skalierung, ablenkungsfreiem Kochmodus und direkter **FamilyOS**-Einkaufslisten-Integration über Supabase.

## Features

- **Dreigleisiger KI-Rezept-Importer (`/import`):**
  1. **Per Link (URL):** Liest strukturierte JSON-LD-Rezepte (`@type: "Recipe"`) und freie Kochblogs aus und sichert Rezeptfotos automatisch im Supabase-Storage-Bucket `cookbook-images`. Erkennt Login-geschützte Seiten (z. B. Cookidoo) mit direktem 1-Klick-Wechsel zu *Text einfügen*.
  2. **Per Text (Copy & Paste):** Wandelt kopierte Rezepte aus Cookidoo, PDFs oder WhatsApp mit Gemini Structured JSON Output (`gemini-4-hydrogen`) ins einheitliche Format um.
  3. **Per Foto / Screenshot:** Multi-Foto-Auslesung (bis zu 5 Seiten gleichzeitig) per Gemini Vision inkl. Erkennung von Thermomix-Symbolen.
- **Deterministische Skalierungs-Engine (`src/lib/scaling.ts`):**
  - Schnellwahl **2 | 4 | 6 | 8 | 10 Personen** plus `–`/`+`.
  - Küchentaugliche Rundung für Gewichte/Volumen (inkl. `g` → `kg` und `ml` → `l`), Stückzahl-Schutz (nie `0` Eier), Mindestmengen für Gewürze/Öl sowie schrittbezogene Teilmengen (`fraction`).
  - **Mixtopf-Überlauf-Warnung** ab > 2,0 l oder ≥ 8 Portionen bei Thermomix-Rezepten.
- **Mobile-First Kochmodus (`/recipes/[id]/cook`):**
  - Screen Wake Lock (`Display bleibt an`), schrittbezogene skalierte Zutaten direkt im Schritt, visuelle Thermomix-Badges, parallele klickbare Live-Timer mit Signalton, Swipe-Navigation und `localStorage`-Fortschrittsspeicherung.
- **Exakte FamilyOS-Einkaufslisten-Integration (`src/lib/familyos-sync.ts`):**
  - Verdrahtet auf eure bestehende FamilyOS-Supabase-Struktur (`lists` mit `list_type = 'shopping'` & `is_shared = true`, `tasks` mit `shopping_category`, `notes`, `assigned_to`, `completed`).
  - Alle Zutaten starten im Modal **ungehakt** – du wählst nur aus, was fehlt.
  - Intelligente Dubletten- & Mengen-Zusammenführung gegen offene FamilyOS-Einträge (z. B. `500 g Kartoffeln` + `500 g Kartoffeln` → `1 kg Kartoffeln`) inklusive automatischer Supermarkt-Kategorie (`Obst & Gemüse`, `Kühlregal`, `Vorrat`, `Backwaren`, …).
- **Suche & Kühlschrank-Modus:** Volltextsuche, 1-Klick-Filter (`Thermomix`, `Ohne TM`, `Favoriten`, `Kind-tauglich`, `Schnell <30 Min.`), Kategorie-Filter und Zutaten-Suche (*„Was habe ich im Kühlschrank?“*).

## 3-Schritt Live-Go-Live (FamilyOS Supabase + Vercel)

1. **Supabase-Migration einmalig ausführen:**
   Öffne im bestehenden FamilyOS-Supabase-Projekt den **SQL Editor** und führe [`supabase/migrations/001_cookbook_schema.sql`](supabase/migrations/001_cookbook_schema.sql) aus. Alle neuen Tabellen nutzen das Präfix `cookbook_`; `cookbook_is_family_member()` erkennt automatisch eure bestehenden FamilyOS-Accounts aus `public.profiles`.
2. **In Vercel deployen & Keys übernehmen:**
   Verbinde `Neriox/Kockapp` mit Vercel und übernimm aus eurem FamilyOS-Projekt:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `ALLOWED_EMAILS`
   Ergänze außerdem `GEMINI_API_KEY` (aus Google AI Studio) für den KI-Importer.
3. **Auth Redirect URL freigeben:**
   Trage in Supabase unter **Authentication → URL Configuration → Redirect URLs** eure neue Kochbuch-URL ein: `https://<eure-kochbuch-domain>/auth/callback`.

## Lokale Entwicklung & Tests

```bash
npm install
npm test
npm run dev
```
> *Ohne gesetzte Supabase-Variablen startet die App automatisch im lokalen Vorschau-Modus mit Beispieldaten im Browser (`localStorage`).*
