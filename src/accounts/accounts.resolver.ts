import { Account } from './models/account.model.js';
import { Parent, ResolveField, Resolver } from '@nestjs/graphql';
import { User } from '../users/models/user.model.js';
import { AccountsService } from './accounts.service.js';
import { Transaction } from './models/transaction.model.js';

@Resolver(() => User)
export class UserAccountsResolver {
  constructor(private readonly accountsService: AccountsService) {}

  @ResolveField(() => [Account])
  accounts(@Parent() user: User) {
    return this.accountsService.findByUserId(user.id);
  }
}

@Resolver(() => Account)
export class AccountsResolver {
  constructor(private readonly accountsService: AccountsService) {}

  @ResolveField(() => String)
  async balance(@Parent() account: Account) {
    const accountBalance = await this.accountsService.getBalances([account.id]);
    return accountBalance.get(account.id)?.balance ?? 0;
  }

  @ResolveField(() => String)
  async available(@Parent() account: Account) {
    const accountBalance = await this.accountsService.getBalances([account.id]);
    return accountBalance.get(account.id)?.available ?? 0;
  }

  @ResolveField(() => [Transaction])
  transactions(@Parent() account: Account) {
    return this.accountsService.getTransactions(account.id);
  }
}
