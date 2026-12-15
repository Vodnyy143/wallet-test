import { Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service.js';
import { MonthlyStats } from './models/monthly_stats.model.js';

@Injectable()
export class UsersService {
  constructor(private readonly prisma: PrismaService) {}

  async findByName(name: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        name,
      },
    });
    if (!user) {
      throw new NotFoundException(`User with name ${name} not found`);
    }

    return user;
  }

  async getMonthlyStats(userId: number) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
    });

    if (!user) {
      throw new NotFoundException(`User with id ${userId} not found`);
    }

    const transactions = await this.prisma.$queryRaw<MonthlyStats[]>`
    SELECT
      TO_CHAR(DATE_TRUNC('month', t.created_at), 'YYYY-MM') AS month,

      COALESCE(
        SUM(
          CASE
            WHEN a_to.user_id = ${userId} THEN t.amount
            ELSE 0
          END
        ), 0
      )::TEXT AS income,

      COALESCE(
        SUM(
          CASE
            WHEN a_from.user_id = ${userId} THEN t.amount
            ELSE 0
          END
        ), 0
      )::TEXT AS expense,

      COUNT(*)::INT AS count

    FROM transactions t

    LEFT JOIN accounts a_from
      ON a_from.id = t.account_from

    LEFT JOIN accounts a_to
      ON a_to.id = t.account_to

    WHERE
      t.status = 'COMPLETED'
      AND (
        a_from.user_id = ${userId}
        OR a_to.user_id = ${userId}
      )

    GROUP BY DATE_TRUNC('month', t.created_at)

    ORDER BY month;
  `;

    return transactions;
  }
}
