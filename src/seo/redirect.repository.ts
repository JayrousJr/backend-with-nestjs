import { BaseRepository } from '@common';
import { Injectable } from '@nestjs/common';
import { ExtendedTransactionClient, PrismaService } from '@prisma';
import { Prisma } from '@db';

@Injectable()
export class RedirectRepository extends BaseRepository {
  constructor(private readonly prisma: PrismaService) {
    super();
  }

  protected get delegate() {
    return this.prisma.db.redirect;
  }

  async upsert(fromPath: string, toPath: string, statusCode = 301) {
    return this.execute(
      this.delegate.upsert({
        where: { fromPath },
        update: { toPath, statusCode, isDeleted: false, deletedAt: null },
        create: { fromPath, toPath, statusCode },
      }),
    );
  }

  /**
   * Records that `fromPath` now lives at `toPath`, inside the caller's
   * transaction. Older redirects into `fromPath` are repointed so visitors
   * never hop through a chain, and any redirect away from `toPath` is retired
   * because `toPath` is live again.
   */
  async moved(tx: ExtendedTransactionClient, fromPath: string, toPath: string) {
    await tx.redirect.updateMany({
      where: { toPath: fromPath, isDeleted: false },
      data: { toPath },
    });
    await tx.redirect.updateMany({
      where: { fromPath: toPath, isDeleted: false },
      data: { isDeleted: true, deletedAt: new Date() },
    });
    await tx.redirect.upsert({
      where: { fromPath },
      update: { toPath, statusCode: 301, isDeleted: false, deletedAt: null },
      create: { fromPath, toPath, statusCode: 301 },
    });
  }

  async findByPath(fromPath: string) {
    return this.execute(this.delegate.findFirst({ where: { fromPath } }));
  }

  async recordHit(id: number) {
    // dbRaw: a plain counter bump shouldn't stamp updatedBy/updatedAt.
    return this.prisma.dbRaw.redirect.update({
      where: { id },
      data: { hitCount: { increment: 1 } },
    });
  }

  async findMany(args: {
    where?: Prisma.RedirectWhereInput;
    skip?: number;
    take?: number;
  }) {
    return this.execute(
      this.delegate.findMany({ ...args, orderBy: { createdAt: 'desc' } }),
    );
  }

  async count(where?: Prisma.RedirectWhereInput) {
    return this.execute(this.delegate.count({ where }));
  }
}
