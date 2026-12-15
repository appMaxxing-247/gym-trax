/**
 * A readable message from anything thrown. Supabase returns plain error objects (not Error
 * instances) with a `message`, so check for that too rather than hiding the real cause.
 */
export function errorMessage(e: unknown, fallback: string): string {
  if (e && typeof e === 'object' && 'message' in e && typeof e.message === 'string' && e.message) {
    return e.message;
  }
  return fallback;
}
