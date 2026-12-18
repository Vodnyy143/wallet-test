import { Field, InputType, Int } from '@nestjs/graphql';
import {
  IsInt,
  IsNotEmpty,
  IsPositive,
  IsString,
  Matches,
  MaxLength,
} from 'class-validator';

@InputType()
export class TransferInput {
  @Field(() => Int)
  @IsInt()
  @IsPositive()
  fromAccountId!: number;

  @Field(() => Int)
  @IsInt()
  @IsPositive()
  toAccountId!: number;

  @Field()
  @IsString()
  @Matches(/^(?!0+(\.0+)?$)\d+(\.\d{1,4})?$/, {
    message: 'amount must be a positive number with up to 4 decimal places',
  })
  amount!: string;

  @Field()
  @IsString()
  @IsNotEmpty()
  @MaxLength(128)
  idempotencyKey!: string;
}
