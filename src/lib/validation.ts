/**
 * Input validation helpers shared by route handlers.
 *
 * These run on every request, so they stay dependency-free and allocation
 * light. The goal is to reject malformed values with a 400 instead of letting
 * Postgres raise a cast error (which would surface as an opaque 500).
 */

// Any RFC 4122 version: seeded rows use v4, future rows may use v7.
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_URL_LENGTH = 2048;
// Un archivo de 1.5 MB en base64 ocupa ~2 MB de texto.
const MAX_DATA_URL_LENGTH = 2_200_000;
const IMAGE_DATA_URL = /^data:image\/(png|jpe?g|webp);base64,[a-z0-9+/=\s]+$/i;

/** True when the value is a canonical UUID. */
export function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_PATTERN.test(value);
}

/**
 * Only absolute http(s) URLs pass. Rejecting every other scheme blocks
 * `javascript:` and `data:` payloads in user supplied URLs such as
 * `companies.plan_image_url`.
 */
export function isHttpUrl(value: unknown): value is string {
  if (typeof value !== "string" || value.length > MAX_URL_LENGTH) return false;

  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:";
  } catch {
    return false;
  }
}

/**
 * Image sources for planos: an absolute http(s) URL or a base64 data URL of a
 * raster image (the form compresses uploads to PNG/JPEG/WebP). SVG is excluded
 * on purpose: it can carry active content.
 */
export function isSafeImageSource(value: unknown): value is string {
  return (
    isHttpUrl(value) ||
    (typeof value === "string" &&
      value.length <= MAX_DATA_URL_LENGTH &&
      IMAGE_DATA_URL.test(value))
  );
}

/**
 * Builds a CSS `url()` value safe to interpolate into a style attribute.
 * `encodeURI` escapes quotes, so the value cannot close the declaration and
 * inject extra CSS properties.
 */
export function cssUrl(value: string | null | undefined): string | undefined {
  return isSafeImageSource(value) ? `url("${encodeURI(value)}")` : undefined;
}
