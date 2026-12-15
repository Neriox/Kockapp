"use client";

import React, { useState } from "react";
import {
  Link2,
  ClipboardPaste,
  Camera,
  Sparkles,
  AlertTriangle,
  ArrowRight,
  RotateCcw,
  Upload,
  X,
  Info,
} from "lucide-react";
import { RecipeEditorForm } from "@/components/RecipeEditorForm";
import type { RecipeFormInput } from "@/types/cookbook";
import { cn } from "@/lib/cn";

type ImportTab = "url" | "text" | "image";

const COOKIDOO_SAMPLE_TEXT = `Cremige Brokkoli-Nudel-Pfanne (Thermomix)
Für 4 Personen

Zutaten:
1 Zwiebel, halbiert
1 Knoblauchzehe
20 g Olivenöl
400 g Brokkoli, in Röschen
300 g Penne oder Fusilli
700 ml Gemüsebrühe
200 g Frischkäse (Kräuter)
1 Prise Muskatnuss
Salz & Pfeffer, nach Geschmack

Zubereitung:
1. Zwiebel und Knoblauch in den Mixtopf geben und 5 Sek./Stufe 5 zerkleinern. Mit dem Spatel nach unten schieben.
2. Olivenöl zugeben und 3 Min./120 °C/Stufe 1 dünsten.
3. Brokkoli, Penne und Gemüsebrühe zugeben und 12 Min./100 °C/Linkslauf/Sanftrührstufe garen.
4. Frischkäse, Muskatnuss sowie Salz & Pfeffer unterrühren (30 Sek./Linkslauf/Stufe 2) und heiß servieren.`;

export function ImportWizard() {
  const [activeTab, setActiveTab] = useState<ImportTab>("url");
  const [urlInput, setUrlInput] = useState("");
  const [textInput, setTextInput] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [sourceName, setSourceName] = useState("");
  const [textPhotoDataUrl, setTextPhotoDataUrl] = useState<string | null>(null);

  const [photoFiles, setPhotoFiles] = useState<File[]>([]);
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const [photoHint, setPhotoHint] = useState("");

  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [authWallMsg, setAuthWallMsg] = useState<string | null>(null);

  const [extractedRecipe, setExtractedRecipe] = useState<RecipeFormInput | null>(null);
  const [usedFallback, setUsedFallback] = useState(false);
  const [fallbackNotice, setFallbackNotice] = useState<string | null>(null);

  async function parseJsonResponse(res: Response) {
    const raw = await res.text();
    if (!raw) {
      throw new Error(`Leere Server-Antwort (HTTP ${res.status}).`);
    }
    try {
      return JSON.parse(raw);
    } catch {
      throw new Error(
        res.status >= 500
          ? `Der Server hat zu lange gebraucht (HTTP ${res.status}). Bitte versuche es gleich noch einmal.`
          : `Unerwartete Server-Antwort (HTTP ${res.status}).`
      );
    }
  }

  async function handleUrlImport(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setAuthWallMsg(null);
    setFallbackNotice(null);

    try {
      const res = await fetch("/api/import/url", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ url: urlInput.trim() }),
      });
      const data = await parseJsonResponse(res);
      if (!res.ok) {
        if (data.errorCode === "AUTH_REQUIRED") {
          setAuthWallMsg(data.message || data.error);
          setSourceUrl(urlInput.trim());
          return;
        }
        throw new Error(data.error || data.message || "Import fehlgeschlagen.");
      }

      setExtractedRecipe(data.recipe);
      setUsedFallback(Boolean(data.usedFallbackParser));
      setFallbackNotice(typeof data.fallbackNotice === "string" ? data.fallbackNotice : null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "URL-Import fehlgeschlagen.");
    } finally {
      setLoading(false);
    }
  }

  async function handleTextImport(e: React.FormEvent) {
    e.preventDefault();
    setLoading(true);
    setErrorMsg(null);
    setAuthWallMsg(null);
    setFallbackNotice(null);

    try {
      const res = await fetch("/api/import/text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          text: textInput,
          sourceUrl: sourceUrl.trim() || null,
          sourceName: sourceName.trim() || null,
          imageDataUrl: textPhotoDataUrl,
        }),
      });
      const data = await parseJsonResponse(res);
      if (!res.ok) {
        throw new Error(data.error || "Text-Import fehlgeschlagen.");
      }
      setExtractedRecipe(data.recipe);
      setUsedFallback(Boolean(data.usedFallbackParser));
      setFallbackNotice(typeof data.fallbackNotice === "string" ? data.fallbackNotice : null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Text-Import fehlgeschlagen.");
    } finally {
      setLoading(false);
    }
  }

  async function handleImageImport(e: React.FormEvent) {
    e.preventDefault();
    if (photoFiles.length === 0) {
      setErrorMsg("Bitte wähle mindestens ein Foto oder einen Screenshot aus.");
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    setAuthWallMsg(null);
    setFallbackNotice(null);

    try {
      const fd = new FormData();
      for (const file of photoFiles) {
        fd.append("images", file);
      }
      if (photoHint.trim()) {
        fd.append("hint", photoHint.trim());
      }

      const res = await fetch("/api/import/image", {
        method: "POST",
        body: fd,
      });
      const data = await parseJsonResponse(res);
      if (!res.ok) {
        throw new Error(data.error || "Foto-Auslesung fehlgeschlagen.");
      }
      setExtractedRecipe(data.recipe);
      setUsedFallback(Boolean(data.usedFallbackParser));
      setFallbackNotice(typeof data.fallbackNotice === "string" ? data.fallbackNotice : null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Foto-Import fehlgeschlagen.");
    } finally {
      setLoading(false);
    }
  }

  function handleSelectPhotos(filesList: FileList | null) {
    if (!filesList) return;
    const next = Array.from(filesList).slice(0, 5);
    setPhotoFiles(next);
    setPhotoPreviews(next.map((f) => URL.createObjectURL(f)));
  }

  function handleSelectTextPhoto(file: File | undefined) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === "string") {
        setTextPhotoDataUrl(reader.result);
      }
    };
    reader.readAsDataURL(file);
  }

  if (extractedRecipe) {
    return (
      <div className="space-y-6">
        <div className="rounded-3xl bg-[var(--tm-sage-soft)] border border-[#2E6F4E]/25 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 text-sm font-bold text-[var(--tm-sage)]">
              <Sparkles className="w-4 h-4" aria-hidden="true" />
              <span>Rezept erfolgreich in einheitliches Format gebracht!</span>
            </div>
            <p className="text-xs sm:text-sm text-[var(--ink-primary)]">
              {usedFallback
                ? fallbackNotice ||
                  "Hinweis: Die automatische Struktur-Erkennung wurde genutzt. Prüfe kurz Zutaten, Skalierungstypen & Thermomix-Badges vor dem Speichern."
                : "Prüfe kurz die extrahierten Zutaten, Thermomix-Parameter und verknüpften Schritte – du kannst alles vor dem Speichern anpassen."}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setExtractedRecipe(null);
              setUsedFallback(false);
              setFallbackNotice(null);
              setErrorMsg(null);
            }}
            className="min-h-[44px] px-4 rounded-2xl bg-white border border-[var(--border-warm)] text-sm font-semibold flex items-center gap-2 shrink-0 cursor-pointer"
          >
            <RotateCcw className="w-4 h-4" aria-hidden="true" />
            <span>Neuen Import starten</span>
          </button>
        </div>

        <RecipeEditorForm
          mode="create"
          initialData={extractedRecipe}
          submitLabel="Importiertes Rezept speichern"
          onCancel={() => setExtractedRecipe(null)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* 3-Tab Switcher */}
      <div
        role="tablist"
        aria-label="Import-Methode wählen"
        className="grid grid-cols-3 gap-2 p-1.5 rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] shadow-xs"
      >
        {(
          [
            { id: "url", label: "Per Link (URL)", icon: Link2 },
            { id: "text", label: "Text einfügen", icon: ClipboardPaste },
            { id: "image", label: "Foto / Buchseite", icon: Camera },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => {
                setActiveTab(tab.id);
                setErrorMsg(null);
              }}
              className={cn(
                "min-h-[48px] px-3 rounded-2xl text-xs sm:text-sm font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer",
                active
                  ? "bg-[var(--brand-terracotta)] text-white shadow-xs"
                  : "text-[var(--ink-secondary)] hover:bg-[var(--bg-subtle)] hover:text-[var(--ink-primary)]"
              )}
            >
              <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span className="truncate">{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Friendly Cookidoo / Login-Wall Fallback Card */}
      {authWallMsg && (
        <div
          role="alert"
          className="rounded-3xl bg-[var(--warn-amber-bg)] border border-amber-300 p-5 space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle
              className="w-5 h-5 text-[var(--warn-amber)] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1">
              <h2 className="font-semibold text-base text-amber-950">
                Direkt-Import durch Login geschützt
              </h2>
              <p className="text-sm text-amber-900 leading-relaxed">{authWallMsg}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveTab("text");
              setAuthWallMsg(null);
            }}
            className="min-h-[44px] px-5 rounded-2xl bg-[var(--ink-primary)] text-white text-sm font-semibold inline-flex items-center gap-2 cursor-pointer"
          >
            <span>Jetzt zu „Text einfügen“ wechseln</span>
            <ArrowRight className="w-4 h-4" aria-hidden="true" />
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-2xl bg-[var(--danger-red-soft)] border border-red-200 p-4 text-sm font-medium text-[var(--danger-red)]"
        >
          {errorMsg}
        </div>
      )}

      {/* Tab 1: URL */}
      {activeTab === "url" && (
        <form
          onSubmit={handleUrlImport}
          className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 shadow-xs space-y-5"
        >
          <div className="space-y-1">
            <h2 className="font-editorial text-xl font-semibold">
              Rezept-Link auslesen
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Funktioniert für freie Rezeptseiten wie Rezeptwelt, Zaubertopf, Food with
              Love, Chefkoch oder Food-Blogs. Das Foto wird automatisch sicher bei euch
              gespeichert.
            </p>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="import-url-input" className="block text-sm font-semibold">
              Rezept-URL
            </label>
            <input
              id="import-url-input"
              type="url"
              required
              value={urlInput}
              onChange={(e) => setUrlInput(e.target.value)}
              placeholder="https://www.rezeptwelt.de/..."
              autoCapitalize="none"
              spellCheck={false}
              className="w-full min-h-[50px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-[52px] px-6 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white font-semibold text-base flex items-center gap-2 shadow-xs disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="w-5 h-5" aria-hidden="true" />
            <span>{loading ? "Lese Rezept & Bild aus…" : "Rezept importieren"}</span>
          </button>
        </form>
      )}

      {/* Tab 2: Copy & Paste Text */}
      {activeTab === "text" && (
        <form
          onSubmit={handleTextImport}
          className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 shadow-xs space-y-5"
        >
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1">
              <h2 className="font-editorial text-xl font-semibold">
                Rezepttext einfügen (Cookidoo, PDF, WhatsApp)
              </h2>
              <p className="text-sm text-[var(--ink-secondary)]">
                Kopiere einfach Titel, Zutaten und Schritte aus Cookidoo oder einem PDF –
                Thermomix-Zeiten, Temperaturen und Linkslauf werden automatisch erkannt.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                setTextInput(COOKIDOO_SAMPLE_TEXT);
                setSourceName("Cookidoo");
              }}
              className="min-h-[38px] px-3.5 rounded-xl border border-[var(--border-warm)] bg-[var(--bg-subtle)] text-xs font-semibold text-[var(--ink-primary)] cursor-pointer"
            >
              Cookidoo-Beispiel einfügen
            </button>
          </div>

          <div className="space-y-1.5">
            <label htmlFor="import-text-area" className="block text-sm font-semibold">
              Kopierter Rezepttext
            </label>
            <textarea
              id="import-text-area"
              rows={10}
              required
              value={textInput}
              onChange={(e) => setTextInput(e.target.value)}
              placeholder="Rezepttitel, Portionen, Zutatenliste und Zubereitungsschritte hier einfügen…"
              className="w-full p-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50 text-sm sm:text-base"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="import-source-name" className="block text-sm font-semibold">
                Quelle / Buch (optional)
              </label>
              <input
                id="import-source-name"
                type="text"
                value={sourceName}
                onChange={(e) => setSourceName(e.target.value)}
                placeholder="z. B. Cookidoo"
                className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="import-source-url" className="block text-sm font-semibold">
                Quell-Link (optional)
              </label>
              <input
                id="import-source-url"
                type="url"
                value={sourceUrl}
                onChange={(e) => setSourceUrl(e.target.value)}
                placeholder="https://cookidoo.de/..."
                className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="min-h-[44px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)] hover:bg-[var(--bg-subtle)] text-sm font-semibold inline-flex items-center gap-2 cursor-pointer">
              <Upload className="w-4 h-4" aria-hidden="true" />
              <span>
                {textPhotoDataUrl ? "Foto ersetzt" : "Optionales Gerichtfoto anhängen"}
              </span>
              <input
                type="file"
                accept="image/*"
                className="visually-hidden"
                onChange={(e) => handleSelectTextPhoto(e.target.files?.[0])}
              />
            </label>
            {textPhotoDataUrl && (
              <button
                type="button"
                onClick={() => setTextPhotoDataUrl(null)}
                className="text-xs font-semibold text-red-700 underline cursor-pointer"
              >
                Foto entfernen
              </button>
            )}
          </div>

          <button
            type="submit"
            disabled={loading}
            className="min-h-[52px] px-6 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] text-white font-semibold text-base flex items-center gap-2 shadow-xs disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="w-5 h-5" aria-hidden="true" />
            <span>{loading ? "Strukturiere Rezept…" : "Text in Kochbuch-Format umwandeln"}</span>
          </button>
        </form>
      )}

      {/* Tab 3: Photo / Screenshot */}
      {activeTab === "image" && (
        <form
          onSubmit={handleImageImport}
          className="rounded-3xl bg-[var(--bg-surface)] border border-[var(--border-warm)] p-6 sm:p-8 shadow-xs space-y-5"
        >
          <div className="space-y-1">
            <h2 className="font-editorial text-xl font-semibold">
              Kochbuchseite oder Screenshot abfotografieren
            </h2>
            <p className="text-sm text-[var(--ink-secondary)]">
              Lade bis zu 5 Fotos hoch (z. B. Seite 1 Zutaten, Seite 2 Zubereitung).
              Gemini Vision liest Mengen, Schritte und Thermomix-Symbole automatisch aus.
            </p>
          </div>

          <div className="rounded-2xl bg-[var(--bg-subtle)]/70 border border-[var(--border-warm)] p-3.5 text-xs sm:text-sm text-[var(--ink-secondary)] flex items-start gap-2.5">
            <Info className="w-4 h-4 shrink-0 text-[var(--brand-terracotta)] mt-0.5" aria-hidden="true" />
            <span>
              Hinweis: Für die automatische Foto-Auslesung muss{" "}
              <code className="px-1 py-0.5 rounded bg-white text-[var(--ink-primary)]">
                GEMINI_API_KEY
              </code>{" "}
              in eurer Umgebung hinterlegt sein.
            </span>
          </div>

          <div>
            <label className="flex flex-col items-center justify-center gap-2 min-h-[150px] p-6 rounded-3xl border-2 border-dashed border-[var(--border-warm)] bg-[var(--bg-canvas)]/60 hover:bg-[var(--bg-subtle)]/60 transition-colors cursor-pointer text-center">
              <Camera className="w-8 h-8 text-[var(--brand-terracotta)]" aria-hidden="true" />
              <span className="font-semibold text-sm sm:text-base text-[var(--ink-primary)]">
                Fotos auswählen oder mit Handykamera aufnehmen
              </span>
              <span className="text-xs text-[var(--ink-secondary)]">
                JPG, PNG oder WebP (bis zu 5 Seiten gleichzeitig)
              </span>
              <input
                type="file"
                accept="image/*"
                multiple
                className="visually-hidden"
                onChange={(e) => handleSelectPhotos(e.target.files)}
              />
            </label>
          </div>

          {photoPreviews.length > 0 && (
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              {photoPreviews.map((src, idx) => (
                <div
                  key={src}
                  className="relative aspect-[3/4] rounded-2xl overflow-hidden border border-[var(--border-warm)]"
                >
                  <img
                    src={src}
                    alt={`Ausgewählte Rezeptseite ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  <button
                    type="button"
                    aria-label={`Bild ${idx + 1} entfernen`}
                    onClick={() => {
                      setPhotoFiles((prev) => prev.filter((_, i) => i !== idx));
                      setPhotoPreviews((prev) => prev.filter((_, i) => i !== idx));
                    }}
                    className="absolute top-1.5 right-1.5 w-7 h-7 rounded-full bg-black/70 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" aria-hidden="true" />
                  </button>
                </div>
              ))}
            </div>
          )}

          <div className="space-y-1.5">
            <label htmlFor="import-photo-hint" className="block text-sm font-semibold">
              Zusätzlicher Hinweis (optional)
            </label>
            <input
              id="import-photo-hint"
              type="text"
              value={photoHint}
              onChange={(e) => setPhotoHint(e.target.value)}
              placeholder="z. B. Thermomix TM6 Buchseite, für 4 Personen"
              className="w-full min-h-[46px] px-4 rounded-2xl border border-[var(--border-warm)] bg-[var(--bg-canvas)]/50"
            />
          </div>

          <button
            type="submit"
            disabled={loading || photoFiles.length === 0}
            className="min-h-[52px] px-6 rounded-2xl bg-[var(--brand-terracotta)] hover:bg-[var(--brand-terracotta-hover)] disabled:opacity-50 text-white font-semibold text-base flex items-center gap-2 shadow-xs cursor-pointer"
          >
            <Sparkles className="w-5 h-5" aria-hidden="true" />
            <span>{loading ? "Gemini liest Fotos aus…" : "Fotos mit KI auslesen"}</span>
          </button>
        </form>
      )}
    </div>
  );
}
