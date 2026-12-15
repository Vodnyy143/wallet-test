import { User } from './models/user.model.js';
import { Args, Parent, Query, ResolveField, Resolver } from '@nestjs/graphql';
import { UsersService } from './users.service.js';
import { MonthlyStats } from './models/monthly_stats.model.js';

@Resolver(() => User)
export class UsersResolver {
  constructor(private readonly usersService: UsersService) {}

  @Query(() => User, { nullable: true })
  user(@Args('name') name: string) {
    return this.usersService.findByName(name);
  }

  @ResolveField(() => [MonthlyStats])
  getMonthlyStats(@Parent() user: User) {
    return this.usersService.getMonthlyStats(user.id);
  }
}
