import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { TransactionStatus } from '../generated/prisma/enums.js';

export type AccountBalance = {
  balance: string;
  available: string;
};

@Injectable()
export class AccountsService {
  constructor(private readonly prisma: PrismaService) {}

  findByUserId(userId: number) {
    return this.prisma.account.findMany({
      where: { userId },
      orderBy: { id: 'asc' },
    });
  }

  async getBalances(
    accountsIds: number[],
  ): Promise<Map<number, AccountBalance>> {
    const [incoming, outgoing] = await Promise.all([
      this.prisma.transaction.groupBy({
        by: ['accountToId'],
        where: {
          accountToId: { in: accountsIds },
          status: TransactionStatus.COMPLETED,
        },
        _sum: { amount: true },
      }),
      this.prisma.transaction.groupBy({
        by: ['accountFromId', 'status'],
        where: {
          accountFromId: { in: accountsIds },
          status: { in: [TransactionStatus.COMPLETED, TransactionStatus.HELD] },
        },
        _sum: { amount: true },
      }),
    ]);

    const accountMap: Map<number, AccountBalance> = new Map();

    for (const accountId of accountsIds) {
      const check = {
        in: 0,
        completedOut: 0,
        heldOut: 0,
      };

      for (const i of incoming) {
        if (i.accountToId !== accountId) {
          continue;
        }
        check.in += i._sum.amount ?? 0;
      }

      for (const o of outgoing) {
        if (o.accountFromId !== accountId) {
          continue;
        }
        if (o.status === TransactionStatus.COMPLETED) {
          check.completedOut += o._sum.amount ?? 0;
        } else if (o.status === TransactionStatus.HELD) {
          check.heldOut += o._sum.amount ?? 0;
        }
      }

      const balance = check.in - check.completedOut;

      accountMap.set(accountId, {
        balance: balance.toFixed(2),
        available: (balance - check.heldOut).toFixed(2),
      });
    }

    return accountMap;
  }

  async getTransactions(accountId: number) {
    const transactions = await this.prisma.transaction.findMany({
      where: {
        status: TransactionStatus.COMPLETED,
        OR: [{ accountToId: accountId }, { accountFromId: accountId }],
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: 100,
    });

    return transactions.map((t) => ({
      amount: (t.accountToId === accountId ? t.amount : -t.amount).toString(),
      createdAt: t.createdAt,
    }));
  }
}
