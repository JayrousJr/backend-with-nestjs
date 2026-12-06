import { toPublicUser } from './public-user';
import type { SafeUser } from './auth.service';

describe('toPublicUser', () => {
  const user = {
    id: 7,
    uniqueId: 'u-1',
    email: 'ann@example.com',
    firstName: 'Ann',
    lastName: 'Lee',
    roleId: 2,
    tenantId: 'acme',
    avatarId: null,
    preferredLocale: 'en',
    emailVerifiedAt: new Date(),
    verificationExpiresAt: null,
    passwordResetExpiresAt: null,
    failedLoginAttempts: 0,
    lockedUntil: null,
    createdById: null,
    updatedById: 1,
    deletedById: null,
    isDeleted: false,
    isActive: true,
    createdAt: new Date(),
    updatedAt: new Date(),
    deletedAt: null,
    role: { id: 2, uniqueId: 'r-1', name: 'USER', createdById: 1 },
    avatar: null,
  } as unknown as SafeUser;

  it('identifies records by uniqueId only', () => {
    const json = JSON.stringify(toPublicUser(user));
    expect(json).not.toMatch(/"(id|roleId|avatarId|\w+ById)"/);
    expect(toPublicUser(user).role).toEqual({ uniqueId: 'r-1', name: 'USER' });
  });

  it('keeps tenantId and drops lockout state', () => {
    const shown = toPublicUser(user);
    expect(shown.tenantId).toBe('acme');
    expect(shown).not.toHaveProperty('failedLoginAttempts');
    expect(shown).not.toHaveProperty('isDeleted');
  });
});
