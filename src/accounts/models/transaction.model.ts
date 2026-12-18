import { Field, ObjectType } from '@nestjs/graphql';

@ObjectType()
export class Transaction {
  @Field()
  amount!: string;

  @Field()
  createdAt!: Date;
}
