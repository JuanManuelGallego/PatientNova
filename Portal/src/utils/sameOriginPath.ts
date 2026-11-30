const BASE = "http://portal.invalid";

/**
 * `raw` as a path on this origin, or null. Resolving it the way the browser will catches the forms a prefix check
 * misses (`/\host`, `/<TAB>/host`), and a path that would come out as `//host` (`/.//host`) is refused too.
 */
export function sameOriginPath(raw: string | null | undefined): string | null {
  if (!raw || !raw.startsWith("/")) return null;
  let url: URL;
  try {
    url = new URL(raw, BASE);
  } catch {
    return null;
  }
  if (url.origin !== BASE || url.pathname.startsWith("//")) return null;
  return `${url.pathname}${url.search}${url.hash}`;
}
