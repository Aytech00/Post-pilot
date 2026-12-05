/** @format */

export type Permission = "read" | "write";

// Turn the scope string a provider returned at token exchange into the
// permissions we store. X returns space-separated scopes, LinkedIn comma-
// separated. If the provider returned none, fall back (we can't verify).
export function permissionsFromScope(
  scope: unknown,
  writeScope: string,
  fallback: Permission[]
): Permission[] {
  if (typeof scope !== "string" || !scope.trim()) return fallback;
  const granted = scope.split(/[\s,]+/).filter(Boolean);
  return granted.includes(writeScope) ? ["read", "write"] : ["read"];
}
