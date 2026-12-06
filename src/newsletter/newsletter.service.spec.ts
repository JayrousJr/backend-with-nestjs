import { Test, TestingModule } from '@nestjs/testing';
import { CurrentUser, RequestContext } from '@common';
import { PrismaService } from '@prisma';
import { NewsletterService } from './newsletter.service';
import { NewsletterRepository } from './newsletter.repository';
import { MailService } from '../mail/mail.service';

describe('NewsletterService', () => {
  let service: NewsletterService;

  const currentUser: CurrentUser = {
    id: 7,
    uniqueId: 'u-7',
    email: 'ada@example.com',
    role: 'user',
    preferredLocale: 'en',
  };
  const subscriber = { id: 3, userId: 7, isActive: true };

  const repository = {
    findByUserId: jest.fn(),
    upsertByUserId: jest.fn(),
    updateByUserId: jest.fn(),
    checkActiveSubscribedUser: jest.fn(),
    checkInActiveSubscribedUser: jest.fn(),
    findMany: jest.fn(),
    count: jest.fn(),
  };
  const mail = { queueNewsletterConfirmation: jest.fn() };
  const prisma = { db: { user: { findFirst: jest.fn() } } };

  beforeEach(async () => {
    jest.resetAllMocks();
    jest.spyOn(RequestContext, 'getUser').mockReturnValue(currentUser);
    prisma.db.user.findFirst.mockResolvedValue({ firstName: 'Ada' });

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        NewsletterService,
        { provide: NewsletterRepository, useValue: repository },
        { provide: MailService, useValue: mail },
        { provide: PrismaService, useValue: prisma },
      ],
    }).compile();

    service = module.get(NewsletterService);
  });

  afterEach(() => jest.restoreAllMocks());

  it("exposes the current user's uniqueId on their own subscription", async () => {
    repository.findByUserId.mockResolvedValue(subscriber);

    await expect(service.getMySubscription()).resolves.toMatchObject({
      userUniqueId: 'u-7',
    });
  });

  it('returns null when the user has never subscribed', async () => {
    repository.findByUserId.mockResolvedValue(null);

    await expect(service.getMySubscription()).resolves.toBeNull();
  });

  it('includes userUniqueId on subscribe and unsubscribe', async () => {
    repository.checkActiveSubscribedUser.mockResolvedValue(null);
    repository.checkInActiveSubscribedUser.mockResolvedValue(null);
    repository.upsertByUserId.mockResolvedValue(subscriber);
    repository.updateByUserId.mockResolvedValue({
      ...subscriber,
      isActive: false,
    });

    await expect(service.subscribe()).resolves.toMatchObject({
      userUniqueId: 'u-7',
    });
    await expect(service.unsubscribe()).resolves.toMatchObject({
      userUniqueId: 'u-7',
      isActive: false,
    });
  });

  it('flattens the related user on admin listings', async () => {
    repository.findMany.mockResolvedValue([
      {
        ...subscriber,
        user: {
          uniqueId: 'u-7',
          email: 'ada@example.com',
          firstName: 'Ada',
          lastName: 'Lovelace',
        },
      },
    ]);
    repository.count.mockResolvedValue(1);

    const result = await service.getSubscribers();

    expect(result.data[0]).toMatchObject({
      userUniqueId: 'u-7',
      email: 'ada@example.com',
      firstName: 'Ada',
      lastName: 'Lovelace',
    });
    expect(result.data[0]).not.toHaveProperty('user');
  });
});
