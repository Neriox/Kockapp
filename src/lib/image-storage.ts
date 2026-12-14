import crypto from "node:crypto";
import dns from "node:dns/promises";
import net from "node:net";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { isSupabaseConfigured } from "@/lib/env";

const MAX_IMAGE_BYTES = 8 * 1024 * 1024; // 8 MB

function isPrivateIp(ip: string): boolean {
  if (net.isIPv4(ip)) {
    const parts = ip.split(".").map(Number);
    if (parts[0] === 10) return true;
    if (parts[0] === 127) return true;
    if (parts[0] === 0) return true;
    if (parts[0] === 169 && parts[1] === 254) return true;
    if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true;
    if (parts[0] === 192 && parts[1] === 168) return true;
    if (parts[0] === 100 && parts[1] >= 64 && parts[1] <= 127) return true;
    return false;
  }
  if (net.isIPv6(ip)) {
    const lower = ip.toLowerCase();
    return (
      lower === "::1" ||
      lower.startsWith("fc") ||
      lower.startsWith("fd") ||
      lower.startsWith("fe80") ||
      lower.startsWith("::ffff:127.") ||
      lower.startsWith("::ffff:10.") ||
      lower.startsWith("::ffff:192.168.")
    );
  }
  return true;
}

export async function assertSafeExternalUrl(rawUrl: string): Promise<URL> {
  const parsed = new URL(rawUrl);
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("Nur http:// oder https:// Links sind erlaubt.");
  }
  const hostname = parsed.hostname.toLowerCase();
  if (
    hostname === "localhost" ||
    hostname.endsWith(".local") ||
    hostname.endsWith(".internal")
  ) {
    throw new Error("Lokale URLs sind aus Sicherheitsgründen blockiert.");
  }

  if (net.isIP(hostname)) {
    if (isPrivateIp(hostname)) {
      throw new Error("Private IP-Adressen sind blockiert.");
    }
    return parsed;
  }

  try {
    const lookups = await dns.lookup(hostname, { all: true });
    for (const entry of lookups) {
      if (isPrivateIp(entry.address)) {
        throw new Error("Zieladresse verweist auf ein privates Netzwerk.");
      }
    }
  } catch (err) {
    if (err instanceof Error && err.message.includes("privates Netzwerk")) {
      throw err;
    }
    // Falls DNS in einer Sandbox fehlschlägt, scheitert fetch anschließend kontrolliert
  }
  return parsed;
}

function extensionFromMime(mimeType: string): string {
  const normalized = mimeType.split(";")[0].trim().toLowerCase();
  switch (normalized) {
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    case "image/jpeg":
    case "image/jpg":
    default:
      return "jpg";
  }
}

export async function uploadImageBufferToStorage(
  buffer: Buffer,
  mimeType: string
): Promise<string | null> {
  if (!isSupabaseConfigured()) {
    // Im Demo-Modus liefern wir einen kompakten Data-URI zurück (falls < 2 MB)
    if (buffer.byteLength <= 2 * 1024 * 1024) {
      return `data:${mimeType};base64,${buffer.toString("base64")}`;
    }
    return null;
  }

  const client = createSupabaseAdminClient() ?? (await createSupabaseServerClient());
  if (!client) return null;

  const ext = extensionFromMime(mimeType);
  const path = `recipes/${new Date().toISOString().slice(0, 10)}/${crypto.randomUUID()}.${ext}`;

  const { error } = await client.storage.from("cookbook-images").upload(path, buffer, {
    contentType: mimeType,
    upsert: false,
  });

  if (error) {
    return null;
  }

  const { data } = client.storage.from("cookbook-images").getPublicUrl(path);
  return data.publicUrl ?? null;
}

export async function archiveRemoteImageUrl(imageUrl: string): Promise<string | null> {
  try {
    const safeUrl = await assertSafeExternalUrl(imageUrl);
    const response = await fetch(safeUrl.toString(), {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; FamilienKochbuch/1.0; +https://kockapp.local)",
        Accept: "image/avif,image/webp,image/png,image/jpeg,*/*;q=0.8",
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) return imageUrl;

    const contentType = response.headers.get("content-type") || "image/jpeg";
    if (!contentType.startsWith("image/")) {
      return imageUrl;
    }

    const arrayBuffer = await response.arrayBuffer();
    if (arrayBuffer.byteLength === 0 || arrayBuffer.byteLength > MAX_IMAGE_BYTES) {
      return imageUrl;
    }

    const stored = await uploadImageBufferToStorage(Buffer.from(arrayBuffer), contentType);
    return stored ?? imageUrl;
  } catch {
    return imageUrl;
  }
}
