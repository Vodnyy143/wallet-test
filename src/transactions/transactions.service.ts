import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { TransactionStatus } from '../generated/prisma/enums.js';
import { Account, Prisma, Transaction } from '../generated/prisma/client.js';

type IdempotentParams = {
  accountFromId: number | null;
  accountToId: number | null;
  amount: string;
};

@Injectable()
export class TransactionsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly accountsService: AccountsService,
  ) {}

  async deposit(input: {
    accountId: number;
    amount: string;
    idempotencyKey: string;
  }) {
    this.assertValidAmount(input.amount);

    return this.runIdempotent(
      input.idempotencyKey,
      {
        accountFromId: null,
        accountToId: input.accountId,
        amount: input.amount,
      },
      async (tx) => {
        const account = await tx.account.findUnique({
          where: { id: input.accountId },
        });
        if (!account) {
          throw new NotFoundException('Account not found');
        }

        return tx.transaction.create({
          data: {
            accountFromId: null,
            accountToId: account.id,
            amount: Number(input.amount),
            idempotencyKey: input.idempotencyKey,
            status: TransactionStatus.COMPLETED,
            parentId: null,
          },
        });
      },
    );
  }

  async withdraw(input: {
    accountId: number;
    amount: string;
    idempotencyKey: string;
  }) {
    this.assertValidAmount(input.amount);

    return this.runIdempotent(
      input.idempotencyKey,
      {
        accountFromId: input.accountId,
        accountToId: null,
        amount: input.amount,
      },
      async (tx) => {
        const account = await tx.account.findUnique({
          where: { id: input.accountId },
        });
        if (!account) {
          throw new NotFoundException('Account not found');
        }

        const balances = await this.accountsService.getBalances([account.id]);

        const balance = Number(balances.get(account.id)?.balance ?? 0);
        const amount = Number(input.amount);

        if (amount > balance) {
          throw new BadRequestException('Insufficient funds');
        }

        return tx.transaction.create({
          data: {
            accountFromId: account.id,
            accountToId: null,
            amount: Number(input.amount),
            idempotencyKey: input.idempotencyKey,
            status: TransactionStatus.COMPLETED,
            parentId: null,
          },
        });
      },
    );
  }

  async transfer(input: {
    fromAccountId: number;
    toAccountId: number;
    amount: string;
    idempotencyKey: string;
  }) {
    this.assertValidAmount(input.amount);
    if (input.fromAccountId === input.toAccountId) {
      throw new BadRequestException('Cannot transfer to the same account');
    }

    return this.runIdempotent(
      input.idempotencyKey,
      {
        accountFromId: input.fromAccountId,
        accountToId: input.toAccountId,
        amount: input.amount,
      },
      async (tx) => {
        const accounts = await this.lockAccounts(tx, [
          input.fromAccountId,
          input.toAccountId,
        ]);

        if (accounts[0].currency !== accounts[1].currency) {
          throw new BadRequestException('The currencies must match');
        }

        const available = await this.getAvailable(tx, input.fromAccountId);

        if (Number(input.amount) > available) {
          throw new BadRequestException('Insufficient funds');
        }

        return tx.transaction.create({
          data: {
            accountFromId: input.fromAccountId,
            accountToId: input.toAccountId,
            amount: Number(input.amount),
            idempotencyKey: input.idempotencyKey,
            status: TransactionStatus.COMPLETED,
            parentId: null,
          },
        });
      },
    );
  }

  private async runIdempotent(
    key: string,
    params: IdempotentParams,
    work: (tx: Prisma.TransactionClient) => Promise<Transaction>,
  ): Promise<Transaction> {
    const existing = await this.prisma.transaction.findUnique({
      where: { idempotencyKey: key },
    });
    if (existing) return this.replay(existing, params);

    try {
      return await this.prisma.$transaction(work);
    } catch (e) {
      if (this.isIdempotencyConflict(e)) {
        const created = await this.prisma.transaction.findUnique({
          where: { idempotencyKey: key },
        });
        if (!created) throw e;
        return this.replay(created, params);
      }
      throw e;
    }
  }

  private replay(existing: Transaction, params: IdempotentParams): Transaction {
    if (
      existing.accountToId === params.accountToId &&
      existing.accountFromId === params.accountFromId &&
      existing.amount === Number(params.amount)
    ) {
      return existing;
    } else {
      throw new ConflictException(
        'Idempotency key reused with different parameters',
      );
    }
  }

  private isIdempotencyConflict(e: unknown): boolean {
    if (e instanceof Prisma.PrismaClientKnownRequestError) {
      console.log(e.code, e.meta);
    }
    return (
      e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002'
    );
  }

  private async lockAccounts(tx: Prisma.TransactionClient, ids: number[]) {
    const uniqueIds = [...new Set(ids)];
    if (uniqueIds.length === 0) {
      return [];
    }

    const accounts = await tx.$queryRaw<{ id: number; currency: string }[]>`
      SELECT id, currency FROM accounts
      WHERE id IN (${Prisma.join(uniqueIds)}) 
      ORDER BY id 
      FOR UPDATE
    `;

    if (accounts.length !== uniqueIds.length) {
      throw new NotFoundException('Accounts not found');
    }

    return accounts;
  }

  private async getAvailable(tx: Prisma.TransactionClient, accountId: number) {
    const [row] = await tx.$queryRaw<{ available: number }[]>`
      SELECT COALESCE(SUM(amount) FILTER (
        WHERE account_to = ${accountId} AND status = 'COMPLETED' 
      ), 0)
      + COALESCE(SUM(-amount) FILTER (
        WHERE account_from = ${accountId} AND status = 'COMPLETED'
                                  ), 0)
      + COALESCE(SUM(-amount) FILTER (
        WHERE account_from = ${accountId} AND status = 'HELD'
                                  ), 0)
      
      AS available
      
      FROM transactions
      WHERE account_to=${accountId} OR account_from=${accountId}
    `;

    return row.available;
  }

  private assertValidAmount(amount: string): void {
    const value = Number(amount);

    if (!Number.isFinite(value) || value <= 0) {
      throw new BadRequestException('Amount must be a positive finite number');
    }
  }
}
