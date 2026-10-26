
import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '@app/common';
import { CreateExpenseDto } from '../dto/create-expense.dto';
import { QueryExpensesDto } from '../dto/create-expense.dto';

type ExpensePeriod = 'today' | 'week' | 'month';

@Injectable()
export class ExpensesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * GET /api/expenses/:businessId
   * List expenses with pagination and optional filters.
   */
  async findAll(
    businessId: string,
    query: QueryExpensesDto,
  ) {
    const {
      page = 1,
      limit = 20,
      category,
      startDate,
      endDate,
    } = query;

    if (
      startDate &&
      endDate &&
      new Date(startDate) > new Date(endDate)
    ) {
      throw new BadRequestException(
        'startDate cannot be later than endDate',
      );
    }

    const where = {
      business_id: businessId,
      ...(category ? { category } : {}),
      ...(startDate || endDate
        ? {
            created_at: {
              ...(startDate
                ? { gte: new Date(startDate) }
                : {}),
              ...(endDate
                ? { lte: new Date(endDate) }
                : {}),
            },
          }
        : {}),
    };

    const skip = (page - 1) * limit;

    const [data, total] = await this.prisma.$transaction([
      this.prisma.expenses.findMany({
        where,
        orderBy: { created_at: 'desc' },
        skip,
        take: limit,
      }),
      this.prisma.expenses.count({ where }),
    ]);

    return {
      data,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  /**
   * GET /api/expenses/:businessId/summary
   * Summarize expenses for today, this week, or this month.
   */
  async getSummary(
    businessId: string,
    period: ExpensePeriod = 'month',
  ) {
    const now = new Date();
    let startDate: Date;
    let endDate: Date | undefined;

    if (period === 'today') {
      startDate = new Date(now);
      startDate.setHours(0, 0, 0, 0);

      endDate = new Date(startDate);
      endDate.setDate(endDate.getDate() + 1);
    } else if (period === 'week') {
      startDate = new Date(now);
      startDate.setHours(0, 0, 0, 0);

      // Monday is the first day of the week.
      const day = startDate.getDay();
      const daysSinceMonday = (day + 6) % 7;
      startDate.setDate(
        startDate.getDate() - daysSinceMonday,
      );
    } else {
      startDate = new Date(
        now.getFullYear(),
        now.getMonth(),
        1,
      );
    }

    const where = {
      business_id: businessId,
      created_at: {
        gte: startDate,
        ...(endDate ? { lt: endDate } : {}),
      },
    };

    const [totalExpenses, aggregate, categories] =
      await Promise.all([
        this.prisma.expenses.count({ where }),

        this.prisma.expenses.aggregate({
          where,
          _sum: { amount: true },
        }),

        this.prisma.expenses.groupBy({
          by: ['category'],
          where,
          _sum: { amount: true },
        }),
      ]);

    const categoryBreakdown: Record<string, number> = {};

    for (const item of categories) {
      categoryBreakdown[item.category] =
        Number(item._sum.amount ?? 0);
    }

    return {
      total_expenses: totalExpenses,
      total_amount: Number(aggregate._sum.amount ?? 0),
      category_breakdown: categoryBreakdown,
    };
  }

  /**
   * POST /api/expenses/:businessId
   * Create an expense.
   */
  async create(
    businessId: string,
    dto: CreateExpenseDto,
  ) {
    return this.prisma.expenses.create({
      data: {
        business_id: businessId,
        category: dto.category,
        amount: dto.amount,
        description: dto.description || null,
        paid_by: dto.paid_by || null,
        payment_method:
          dto.payment_method === 'transfer'
            ? 'transfer'
            : 'cash',
        created_by: dto.created_by || null,
      },
    });
  }

  /**
   * DELETE /api/expenses/:businessId/:id
   * Delete an expense belonging to the specified business.
   */
  async remove(businessId: string, id: string) {
    const result = await this.prisma.expenses.deleteMany({
      where: {
        id,
        business_id: businessId,
      },
    });

    if (result.count === 0) {
      throw new NotFoundException('Expense not found');
    }

    return {
      message: 'Expense deleted',
      id,
    };
  }
}
