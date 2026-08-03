/**
 * MOM 진행률/개봉 결과 응답 조립 — `BoardService`(GET board)와 `MomService`(GET /mom)가
 * 공유한다. 개봉 전엔 진행률만 보여준다.
 *
 * 개봉 후 `totalVotes`·`distribution`은 `MomAward`(수상자만 저장)가 아니라 `MomVote`를
 * `targetId`로 다시 집계해서 만든다 — 대상(targetId)은 애초에 비식별 대상이 아니라 "누가
 * MOM 후보로 지목됐는가" 자체가 공개 정보이기 때문이다(비식별 대상은 voterHash뿐).
 * `MomAward`는 랭킹 쿼리 전용 비정규화 테이블이라 승자 외 득표 분포를 담지 않는다
 * (DATA-MODEL 4-2) — 여기서 그 테이블을 재사용하면 API.md 9장의 다자 분포 예시를 만들 수 없다.
 */
import { MOM_MIN_VOTES_FOR_DISTRIBUTION } from '@match-mate/shared';
import { computeMomVoterHash } from '../common/mom-hash.util';
import type { PrismaService } from '../prisma/prisma.service';

export interface MomMatchBrief {
  id: string;
  momStatus: string;
  momRevealedAt: Date | null;
}

/**
 * @param secret `MOM_VOTE_SECRET` — 호출부가 ConfigService에서 미리 읽어 넘긴다
 * @param eligibleCount 해당 매치의 출석 체크 인원 수(자격자 총원)
 */
export async function loadMomView(
  prisma: PrismaService,
  secret: string,
  match: MomMatchBrief,
  eligibleCount: number,
  userId: string,
) {
  if (match.momStatus === 'NOT_OPEN') {
    return {
      status: match.momStatus,
      votedCount: 0,
      eligibleCount,
      iVoted: false,
      result: null,
    };
  }

  const myHash = computeMomVoterHash(secret, match.id, userId);
  const [votedCount, myVote] = await Promise.all([
    prisma.momVote.count({ where: { matchId: match.id } }),
    prisma.momVote.findUnique({
      where: { matchId_voterHash: { matchId: match.id, voterHash: myHash } },
    }),
  ]);

  if (match.momStatus === 'OPEN') {
    return {
      status: match.momStatus,
      votedCount,
      eligibleCount,
      iVoted: Boolean(myVote),
      result: null,
    };
  }

  // REVEALED | SKIPPED — MomVote를 targetId로 재집계(tryReveal과 같은 쿼리 형태)
  const tally = await prisma.momVote.groupBy({
    by: ['targetId'],
    where: { matchId: match.id },
    _count: { _all: true },
    orderBy: { _count: { targetId: 'desc' } },
  });

  if (tally.length === 0) {
    return {
      status: match.momStatus,
      votedCount,
      eligibleCount,
      iVoted: Boolean(myVote),
      result: { totalVotes: 0, winners: [], distribution: null },
    };
  }

  const users = await prisma.user.findMany({
    where: { id: { in: tally.map((t) => t.targetId) } },
    select: { id: true, name: true },
  });
  const userById = new Map(users.map((u) => [u.id, u]));
  const totalVotes = tally.reduce((sum, t) => sum + t._count._all, 0);
  const maxVotes = tally[0]._count._all;
  const winners = tally
    .filter((t) => t._count._all === maxVotes)
    .map((t) => ({
      user: userById.get(t.targetId) ?? { id: t.targetId, name: '' },
      voteCount: t._count._all,
    }));
  const distribution =
    totalVotes >= MOM_MIN_VOTES_FOR_DISTRIBUTION
      ? tally.map((t) => ({
          user: userById.get(t.targetId) ?? { id: t.targetId, name: '' },
          voteCount: t._count._all,
        }))
      : null;

  return {
    status: match.momStatus,
    votedCount,
    eligibleCount,
    iVoted: Boolean(myVote),
    result: {
      revealedAt: match.momRevealedAt?.toISOString() ?? null,
      totalVotes,
      winners,
      distribution,
    },
  };
}
