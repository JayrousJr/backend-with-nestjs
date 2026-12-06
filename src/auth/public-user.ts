import type { SafeUser } from './auth.service';

/** Columns that only make sense inside the database. */
const INTERNAL_COLUMNS = new Set(['id', 'isDeleted', 'deletedAt']);

/** Lockout and token bookkeeping a client has no use for. */
const AUTH_STATE = new Set([
  'failedLoginAttempts',
  'lockedUntil',
  'verificationExpiresAt',
  'passwordResetExpiresAt',
]);

function isInternal(key: string, value: unknown): boolean {
  if (INTERNAL_COLUMNS.has(key)) return true;
  // Foreign keys (roleId, createdById …) are numeric; tenantId is a string.
  return key.endsWith('Id') && (typeof value === 'number' || value === null);
}

function withoutInternal(record: object): Record<string, unknown> {
  return Object.fromEntries(
    Object.entries(record).filter(([key, value]) => !isInternal(key, value)),
  );
}

/**
 * A user as REST responses show it: the fields GraphQL exposes, identified by
 * uniqueId only. GraphQL hides the rest through `@HideField`; plain JSON
 * serialization would leak every column.
 */
export function toPublicUser(user: SafeUser): Record<string, unknown> {
  const { role, avatar, ...rest } = user;
  const fields = Object.fromEntries(
    Object.entries(withoutInternal(rest)).filter(
      ([key]) => !AUTH_STATE.has(key),
    ),
  );
  return {
    ...fields,
    role: withoutInternal(role),
    avatar: avatar ? withoutInternal(avatar) : null,
  };
}
