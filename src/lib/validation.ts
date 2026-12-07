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
 * Builds a CSS `url()` value safe to interpolate into a style attribute.
 * `encodeURI` escapes quotes, so the value cannot close the declaration and
 * inject extra CSS properties.
 */
export function cssUrl(value: string | null | undefined): string | undefined {
  return isHttpUrl(value) ? `url("${encodeURI(value)}")` : undefined;
}
