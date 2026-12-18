import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { AccountsService } from '../accounts/accounts.service.js';
import { TransactionStatus } from '../generated/prisma/enums.js';
import { Prisma, Transaction } from '../generated/prisma/client.js';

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
  }) {}

  async transfer(input: {
    fromAccountId: number;
    toAccountId: number;
    amount: string;
    idempotencyKey: string;
  }) {
    const fromAccount = await this.prisma.account.findUnique({
      where: { id: input.fromAccountId },
    });
    if (!fromAccount) {
      throw new NotFoundException('Account not found');
    }

    const toAccount = await this.prisma.account.findUnique({
      where: { id: input.toAccountId },
    });
    if (!toAccount) {
      throw new NotFoundException('Account not found');
    }

    const fromBalance = await this.accountsService.getBalances([
      fromAccount.id,
    ]);

    if (
      Number(input.amount) <=
        Number(fromBalance.get(fromAccount.id)?.balance) &&
      input.fromAccountId !== input.toAccountId
    ) {
      const newTransaction = await this.prisma.transaction.create({
        data: {
          accountFromId: fromAccount.id,
          accountToId: toAccount.id,
          amount: Number(input.amount),
          idempotencyKey: input.idempotencyKey,
          status: TransactionStatus.COMPLETED,
          parentId: null,
        },
      });
      return newTransaction;
    } else {
      throw new BadRequestException('Insufficient funds');
    }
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

  private async lockAccounts(tx: Prisma.TransactionClient, ids: number[]) {}

  private async getAvailable(tx: Prisma.TransactionClient, accountId: number) {}

  private assertValidAmount(amount: string) {
    if (Number(amount) < 0) {
      return false;
    }

    return true;
  }
}
