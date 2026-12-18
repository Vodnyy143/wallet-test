import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module.js';
import { AccountsService } from './accounts.service.js';
import { AccountsResolver, UserAccountsResolver } from './accounts.resolver.js';

@Module({
  imports: [PrismaModule],
  providers: [AccountsService, UserAccountsResolver, AccountsResolver],
  exports: [AccountsService],
})
export class AccountsModule {}
