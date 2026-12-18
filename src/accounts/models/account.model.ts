import { Field, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class Account {
  id!: number;

  @Field()
  currency!: string;
}
