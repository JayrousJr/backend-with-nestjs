/** MAJOR[.MINOR[.PATCH[.BUILD]]], each part a number of at most 9 digits. */
export const VERSION_PATTERN = /^\d{1,9}(\.\d{1,9}){0,3}$/;

export function parseVersion(version: string): number[] | null {
  if (!VERSION_PATTERN.test(version)) return null;
  return version.split('.').map(Number);
}

/** Negative, zero or positive as `a` is older than, equal to or newer than `b`. Missing parts count as 0. */
export function compareVersions(a: number[], b: number[]): number {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const diff = (a[i] ?? 0) - (b[i] ?? 0);
    if (diff !== 0) return diff;
  }
  return 0;
}
