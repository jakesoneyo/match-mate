/**
 * 회비 장부 — 방향 A(F8, API.md 4장). 팀이 실제로 쓰던 구글시트(선수×월 "ㅇ" 표시)를
 * `DuesPayment` 행 존재=납부 규약으로 그대로 대체한다. 별도 boolean 컬럼 없음(F8-3).
 */
import { Injectable } from '@nestjs/common';
import type { ToggleDuesPaymentInput } from '@match-mate/shared';
import { AppException } from '../common/exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';

const YEAR_MONTH_RE = /^\d{4}-\d{2}$/;

@Injectable()
export class DuesService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * 연도 단위 그리드(1~12월 × 멤버, API.md `GET /teams/me/dues`). year 생략 시 이번 해(UTC)를 쓴다.
   * `startsWith`로 그 연도 행만 걸러내 12개월치를 멤버별 맵으로 채운다(N+1 없이 쿼리 3회).
   */
  async getGrid(teamId: string, year?: number) {
    const y = year ?? new Date().getUTCFullYear();
    const yearPrefix = `${y}-`;

    const [team, members, payments] = await Promise.all([
      this.prisma.team.findUniqueOrThrow({
        where: { id: teamId },
        select: { monthlyDuesAmount: true },
      }),
      this.prisma.user.findMany({
        where: { teamId },
        select: { id: true, name: true, duesOverrideAmount: true },
        orderBy: { joinedAt: 'asc' },
      }),
      this.prisma.duesPayment.findMany({
        where: { teamId, yearMonth: { startsWith: yearPrefix } },
      }),
    ]);

    const paymentsByUser = new Map<
      string,
      Map<string, { amount: number; paidAt: Date }>
    >();
    for (const p of payments) {
      const byMonth = paymentsByUser.get(p.userId) ?? new Map();
      byMonth.set(p.yearMonth, { amount: p.amount, paidAt: p.paidAt });
      paymentsByUser.set(p.userId, byMonth);
    }

    return {
      year: y,
      monthlyAmount: team.monthlyDuesAmount,
      members: members.map((m) => {
        const byMonth = paymentsByUser.get(m.id) ?? new Map();
        const monthlyPayments: Record<
          string,
          { amount: number; paidAt: string } | null
        > = {};
        let totalPaid = 0;
        for (let month = 1; month <= 12; month++) {
          const key = `${y}-${String(month).padStart(2, '0')}`;
          const entry = byMonth.get(key);
          if (entry) {
            monthlyPayments[key] = {
              amount: entry.amount,
              paidAt: entry.paidAt.toISOString(),
            };
            totalPaid += entry.amount;
          } else {
            monthlyPayments[key] = null;
          }
        }
        return {
          user: { id: m.id, name: m.name },
          overrideAmount: m.duesOverrideAmount,
          payments: monthlyPayments,
          totalPaid,
        };
      }),
    };
  }

  /**
   * 납부 토글(ADMIN 전용, `PUT /teams/me/dues/:userId/:yearMonth`).
   * `paid:false` → 행 삭제(멱등, 없어도 200). `paid:true` → upsert —
   * amount 생략 시 `duesOverrideAmount ?? Team.monthlyDuesAmount`로 채우고, 이미 있는 행에
   * amount 없이 재호출하면 upsert의 update 절이 빈 객체가 되어 기존 값을 덮어쓰지 않는다.
   */
  async togglePayment(
    teamId: string,
    targetUserId: string,
    yearMonth: string,
    input: ToggleDuesPaymentInput,
  ) {
    if (!YEAR_MONTH_RE.test(yearMonth)) {
      throw new AppException(
        400,
        'INVALID_YEAR_MONTH',
        'yearMonth는 YYYY-MM 형식이어야 합니다.',
      );
    }

    // 팀 격리 — 다른 팀의 userId면 404(API.md 4장)
    const target = await this.prisma.user.findFirst({
      where: { id: targetUserId, teamId },
      select: { id: true, duesOverrideAmount: true },
    });
    if (!target) {
      throw new AppException(404, 'NOT_FOUND', '해당 멤버를 찾을 수 없습니다.');
    }

    if (!input.paid) {
      await this.prisma.duesPayment.deleteMany({
        where: { teamId, userId: targetUserId, yearMonth },
      });
      return { userId: targetUserId, yearMonth, paid: false as const };
    }

    let createAmount = input.amount;
    if (createAmount === undefined) {
      if (target.duesOverrideAmount != null) {
        createAmount = target.duesOverrideAmount;
      } else {
        const team = await this.prisma.team.findUniqueOrThrow({
          where: { id: teamId },
          select: { monthlyDuesAmount: true },
        });
        createAmount = team.monthlyDuesAmount;
      }
    }

    const row = await this.prisma.duesPayment.upsert({
      where: {
        teamId_userId_yearMonth: { teamId, userId: targetUserId, yearMonth },
      },
      create: { teamId, userId: targetUserId, yearMonth, amount: createAmount },
      // amount가 없는 재호출은 빈 update — 기존 amount를 그대로 유지한다(계약대로)
      update: input.amount !== undefined ? { amount: input.amount } : {},
    });

    return {
      userId: row.userId,
      yearMonth: row.yearMonth,
      paid: true as const,
      amount: row.amount,
      paidAt: row.paidAt.toISOString(),
    };
  }
}
