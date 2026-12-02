/** Client-only helpers for honest room share links (clipboard / Web Share). */

export function readRoomQueryParam(): string | null {
  if (typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("room");
  return value?.trim() || null;
}

/** Build a shareable studio URL that deep-links the room query. */
export function buildRoomShareUrl(room: { id: string; slug: string }): string {
  if (typeof window === "undefined") return "";
  const params = new URLSearchParams(window.location.search);
  params.set("room", room.slug || room.id);
  params.delete("authError");
  params.delete("authMock");
  const qs = params.toString();
  return `${window.location.origin}${window.location.pathname}${qs ? `?${qs}` : ""}${window.location.hash}`;
}

export type ShareResult = "shared" | "copied";

/**
 * Prefer Web Share when available; otherwise copy with clipboard.
 * Throws AbortError when the user cancels the share sheet.
 */
export async function shareOrCopyUrl(
  url: string,
  title: string,
): Promise<ShareResult> {
  if (!url) {
    throw new Error("No share link available yet");
  }

  if (typeof navigator !== "undefined" && typeof navigator.share === "function") {
    try {
      await navigator.share({ title, text: title, url });
      return "shared";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        throw err;
      }
      // Fall through to clipboard for denied / unsupported share payloads.
    }
  }

  if (!navigator.clipboard?.writeText) {
    throw new Error("Clipboard and Web Share are unavailable in this browser");
  }
  await navigator.clipboard.writeText(url);
  return "copied";
}
