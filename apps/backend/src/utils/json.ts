/**
 * Parse the given JSON string fields of a record, returning a new object.
 * Used for Prisma models that store JSON as text columns.
 */
export function parseJsonFields<T extends Record<string, unknown>>(
  record: T,
  fields: (keyof T)[]
): T {
  const out: Record<string, unknown> = { ...record };
  for (const field of fields) {
    const value = record[field];
    if (typeof value === 'string') {
      out[field as string] = JSON.parse(value);
    }
  }
  return out as T;
}
