import { Field, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class MonthlyStats {
  @Field()
  month!: string;

  @Field()
  income!: string;

  @Field()
  expense!: string;

  @Field()
  count!: number;
}
