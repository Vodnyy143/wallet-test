import { Args, Mutation, Resolver } from '@nestjs/graphql';
import { TransactionsService } from './transactions.service.js';
import { Transaction } from '../accounts/models/transaction.model.js';
import { DepositInput } from './dtos/deposit.input.js';
import { TransferInput } from './dtos/transfer.input.js';

@Resolver()
export class TransactionsResolver {
  constructor(private readonly transactionsService: TransactionsService) {}

  @Mutation(() => Transaction)
  deposit(@Args('input') input: DepositInput) {
    return this.transactionsService.deposit(input);
  }

  @Mutation(() => Transaction)
  transfer(@Args('input') input: TransferInput) {
    return this.transactionsService.transfer(input);
  }
}
