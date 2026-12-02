/** Joins truthy CSS class names into a single space-delimited string. */
export function cn(...parts: Array<string | false | null | undefined>): string {
  return parts.filter(Boolean).join(' ');
}
