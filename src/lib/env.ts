export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim();
  const key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && key && url.startsWith("http"));
}

export function isGeminiConfigured(): boolean {
  return Boolean(process.env.GEMINI_API_KEY?.trim());
}

export function getGeminiModel(): string {
  const raw = process.env.GEMINI_MODEL?.trim();
  if (
    !raw ||
    raw.startsWith("gemini-2.5") ||
    raw.startsWith("gemini-2.0") ||
    raw.startsWith("gemini-1.5")
  ) {
    return "gemini-4-hydrogen";
  }
  return raw;
}

export function normalizeGoogleEmail(email: string): string {
  return email.trim().toLowerCase().replace(/@googlemail\.com$/, "@gmail.com");
}

export function getAllowedFamilyEmails(): string[] {
  // Unterstützt sowohl FamilyOS-Standard (ALLOWED_EMAILS) als auch ALLOWED_FAMILY_EMAILS
  const raw =
    process.env.ALLOWED_EMAILS?.trim() ||
    process.env.ALLOWED_FAMILY_EMAILS?.trim() ||
    "";
  if (!raw) return [];
  return raw
    .split(",")
    .map((entry) => normalizeGoogleEmail(entry))
    .filter(Boolean);
}

export function isEmailAllowed(email: string | null | undefined): boolean {
  const allowed = getAllowedFamilyEmails();
  if (allowed.length === 0) return true;
  if (!email) return false;
  return allowed.includes(normalizeGoogleEmail(email));
}
