import { Test, TestingModule } from '@nestjs/testing';
import { VisitorsService } from './visitors.service';
import { VisitorsRepository } from './visitors.repository';

describe('VisitorsService', () => {
  let service: VisitorsService;

  const row = (user: { uniqueId: string } | null) => ({
    id: 42,
    path: '/pricing',
    referrer: null,
    userAgent: 'jest',
    ipHash: 'abc',
    country: null,
    sessionId: 'session-1',
    userId: user ? 7 : null,
    user,
    createdAt: new Date('2026-12-01T00:00:00Z'),
  });

  const repository = {
    createPageView: jest.fn(),
    findPageViews: jest.fn(),
    countPageViews: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        VisitorsService,
        { provide: VisitorsRepository, useValue: repository },
      ],
    }).compile();

    service = module.get(VisitorsService);
  });

  it("returns the viewer's uniqueId instead of the related user row", async () => {
    repository.createPageView.mockResolvedValue(row({ uniqueId: 'u-7' }));

    const view = await service.trackPageView(
      { path: '/pricing', sessionId: 'session-1' },
      '127.0.0.1',
      'jest',
      7,
    );

    expect(view.userUniqueId).toBe('u-7');
    expect(view).not.toHaveProperty('user');
  });

  it('leaves userUniqueId null for anonymous views', async () => {
    repository.createPageView.mockResolvedValue(row(null));

    const view = await service.trackPageView(
      { path: '/pricing', sessionId: 'session-1' },
      undefined,
      'jest',
    );

    expect(view.userUniqueId).toBeNull();
  });

  it('maps every listed page view', async () => {
    repository.findPageViews.mockResolvedValue([
      row({ uniqueId: 'u-7' }),
      row(null),
    ]);
    repository.countPageViews.mockResolvedValue(2);

    const result = await service.getPageViews();

    expect(result.data.map((v) => v.userUniqueId)).toEqual(['u-7', null]);
    expect(result.data[0]).not.toHaveProperty('user');
  });
});
