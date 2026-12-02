/**
 * 데모 팀 시드 스크립트(DATA-MODEL 5-4 · PLAN C-5 · CLAUDE.md 데모 계정 규약).
 *
 * - `email='admin'` 유저가 이미 있으면 전부 스킵한다(멱등).
 * - `--reset` 플래그는 `isDemo=true` 팀만 지우고 다시 심는다 — 쿼리에 그 조건이 물리적으로
 *   들어가 있어 실제 팀 데이터는 어떤 경우에도 삭제되지 않는다(실사용 데이터 격리 원칙).
 * - 비밀번호는 admin 포함 전부 정상 bcrypt 해시 경로를 탄다. 인증 없이 호출 가능한 우회
 *   엔드포인트는 없다 — 이 스크립트는 DB에 직접 쓰는 1회성 CLI일 뿐이다.
 * - `pnpm --filter api seed`로 실행한다. CI에서는 실행하지 않는다(운영 DB 오염 방지).
 */
import 'dotenv/config';
import Module from 'node:module';

/**
 * 이 저장소의 소스는 `nodenext` 컨벤션대로 `.js` 확장자로 상대 import를 쓴다
 * (컴파일 후엔 실제로 `.js`가 생기므로 `nest build`·Jest(moduleNameMapper)에서는 문제가 없다).
 * 하지만 이 스크립트는 `ts-node`(CJS, 트랜스파일만)로 직접 실행되어 `client.ts`만 존재하고
 * `client.js`는 없다 — Jest의 `moduleNameMapper`와 같은 역할을 Node 요청 훅으로 대신한다.
 * (참고: PLAN에 없던 판단이라 보고에도 남긴다 — ts-node/CJS + nodenext 조합의 알려진 간극)
 */
const resolveFilename = (
  Module as unknown as {
    _resolveFilename: (request: string, ...rest: unknown[]) => string;
  }
)._resolveFilename;
(
  Module as unknown as {
    _resolveFilename: (request: string, ...rest: unknown[]) => string;
  }
)._resolveFilename = function patchedResolveFilename(
  this: unknown,
  request: string,
  ...rest: unknown[]
): string {
  if (
    request.endsWith('.js') &&
    (request.startsWith('./') || request.startsWith('../'))
  ) {
    try {
      return resolveFilename.apply(this, [request, ...rest]);
    } catch {
      return resolveFilename.apply(this, [request.slice(0, -3), ...rest]);
    }
  }
  return resolveFilename.apply(this, [request, ...rest]);
};

import * as bcrypt from 'bcrypt';
import { PrismaPg } from '@prisma/adapter-pg';
import {
  calcPlayerPower,
  generateSchedule,
  mulberry32,
  seededShuffle,
  splitTeams,
} from '@match-mate/shared';
import type { PlayedGame } from '@match-mate/shared';
import { PrismaClient } from '../src/generated/prisma/client.js';
import { computeMomVoterHash } from '../src/common/mom-hash.util';

const BCRYPT_COST = 10;
const DEMO_INVITE_CODE = 'DEMO0000';
const DEMO_TEAM_NAME = 'MATCH MATE 데모팀';

/**
 * 지난 매치 설정 — 날짜는 시드 실행 시각 기준 상대값이라(`daysAgo`) 언제 돌려도 목록 기본 윈도우
 * (오늘 ±30일)와 랭킹 윈도우(90일) 안에 들어온다. 절대 날짜를 박으면 시간이 지나 화면이 비어 버린다.
 * absentMod: 인덱스가 이 값으로 나눠떨어지는 팀원은 불참(출석률에 변화를 주기 위함).
 */
const PAST_MATCHES = [
  { daysAgo: 1, seed: 20261201, absentMod: 7, momIdx: 1, secondIdx: 4 },
  { daysAgo: 8, seed: 20261124, absentMod: 5, momIdx: 3, secondIdx: 6 },
  { daysAgo: 15, seed: 20261117, absentMod: 6, momIdx: 5, secondIdx: 2 },
  { daysAgo: 22, seed: 20261110, absentMod: 9, momIdx: 2, secondIdx: 7 },
];

/** 오늘(UTC 날짜) 기준 N일 뒤 20:00 KST(=11:00 UTC) 킥오프 */
function kickoffOn(daysFromToday: number): Date {
  const now = new Date();
  return new Date(
    Date.UTC(
      now.getUTCFullYear(),
      now.getUTCMonth(),
      now.getUTCDate() + daysFromToday,
      11,
    ),
  );
}

/** 데모 팀 채팅 샘플 — [작성자 인덱스(allPlayers), 몇 시간 전, 내용] */
const CHAT_SAMPLES: Array<[number, number, string]> = [
  [0, 120, '이번 주 토요일 경기 투표 부탁드려요!'],
  [3, 119, '참석합니다 :)'],
  [5, 117, '저도 갑니다. 조끼 챙겨갈게요'],
  [8, 100, '다음 주는 구장이 어디예요?'],
  [0, 99, '한강풋살파크 그대로입니다'],
  [11, 80, '지난 경기 MOM 누구였죠? 궁금해요'],
  [4, 79, '앱에서 결과 확인해보세요 ㅋㅋ'],
  [2, 30, '골키퍼 장갑 새로 샀어요'],
  [6, 29, '오 기대되네요'],
  [0, 5, '내일 경기 비 예보 있어요. 우천 시 공지 드릴게요'],
];

const DEFAULT_JERSEYS = [
  { squad: 'A' as const, label: '주황', colorHex: '#F97316' },
  { squad: 'B' as const, label: '검정', colorHex: '#111827' },
  { squad: 'C' as const, label: '형광', colorHex: '#A3E635' },
];

/** 가짜 팀원 17명 — 실제 팀원 이름은 한 명도 없다(CLAUDE.md 규약). GOLEIRO 3명 포함 */
const FAKE_MEMBERS: Array<{
  name: string;
  rating: 'S' | 'A' | 'B' | 'C';
  position: 'PIVO' | 'ALA' | 'FIXO' | 'GOLEIRO';
}> = [
  { name: '데모01', rating: 'S', position: 'GOLEIRO' },
  { name: '데모02', rating: 'A', position: 'GOLEIRO' },
  { name: '데모03', rating: 'B', position: 'GOLEIRO' },
  { name: '데모04', rating: 'S', position: 'PIVO' },
  { name: '데모05', rating: 'S', position: 'ALA' },
  { name: '데모06', rating: 'A', position: 'PIVO' },
  { name: '데모07', rating: 'A', position: 'ALA' },
  { name: '데모08', rating: 'A', position: 'FIXO' },
  { name: '데모09', rating: 'A', position: 'ALA' },
  { name: '데모10', rating: 'B', position: 'PIVO' },
  { name: '데모11', rating: 'B', position: 'ALA' },
  { name: '데모12', rating: 'B', position: 'FIXO' },
  { name: '데모13', rating: 'B', position: 'ALA' },
  { name: '데모14', rating: 'C', position: 'PIVO' },
  { name: '데모15', rating: 'C', position: 'ALA' },
  { name: '데모16', rating: 'C', position: 'FIXO' },
  { name: '데모17', rating: 'C', position: 'ALA' },
];

/**
 * MOM 투표 배분표를 만든다 — voterIndex → targetIndex(전원 자기 자신 제외).
 * `majorityIndex`가 `majorityCount`표로 단독 1위가 되도록 몰아주고 나머지는 흩뿌린다
 * (공동 수상 케이스는 F4-6 유닛/통합 테스트가 이미 커버하므로 데모는 "명확한 1위"로 둔다).
 */
function buildVotePlan(
  n: number,
  majorityIndex: number,
  majorityCount: number,
  secondIndex: number,
  secondCount: number,
): number[] {
  const plan: number[] = new Array(n).fill(-1);
  const assign = (target: number, count: number) => {
    let assigned = 0;
    for (let v = 0; v < n && assigned < count; v++) {
      if (plan[v] !== -1 || v === target) continue;
      plan[v] = target;
      assigned++;
    }
  };
  assign(majorityIndex, majorityCount);
  assign(secondIndex, secondCount);
  for (let v = 0; v < n; v++) {
    if (plan[v] !== -1) continue;
    const candidate = (v + 5) % n;
    plan[v] = candidate === v ? (v + 6) % n : candidate;
  }
  return plan;
}

async function main() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL이 설정돼 있지 않습니다(.env 확인).');
  }
  const momSecret = process.env.MOM_VOTE_SECRET;
  if (!momSecret) {
    throw new Error('MOM_VOTE_SECRET이 설정돼 있지 않습니다(.env 확인).');
  }

  const adapter = new PrismaPg({ connectionString, max: 5 });
  const prisma = new PrismaClient({ adapter });

  try {
    if (process.argv.includes('--reset')) {
      // isDemo=true 조건이 물리적으로 들어간다 — 실제 팀은 이 쿼리로 절대 지워지지 않는다
      const deleted = await prisma.team.deleteMany({ where: { isDemo: true } });
      console.log(`[seed] --reset: 데모 팀 ${deleted.count}개 삭제`);
    }

    const existingAdmin = await prisma.user.findUnique({
      where: { email: 'admin' },
    });
    if (existingAdmin) {
      console.log('[seed] admin 계정이 이미 있어 시드를 스킵합니다(멱등).');
      return;
    }

    console.log('[seed] 데모 팀 생성 중...');
    const team = await prisma.team.create({
      data: {
        name: DEMO_TEAM_NAME,
        inviteCode: DEMO_INVITE_CODE,
        isDemo: true,
        regularWeekday: 6,
        regularTime: '20:00',
        regularVenueName: '한강풋살파크',
        regularVenueAddr: '서울 영등포구 여의동로 330',
        jerseys: { createMany: { data: DEFAULT_JERSEYS } },
      },
      include: { jerseys: true },
    });

    const adminPasswordHash = await bcrypt.hash('admin', BCRYPT_COST);
    const admin = await prisma.user.create({
      data: {
        teamId: team.id,
        email: 'admin',
        passwordHash: adminPasswordHash,
        name: '데모관리자',
        role: 'ADMIN',
        rating: 'A',
        position: 'PIVO',
      },
    });

    // 데모 팀원은 로그인 화면에 노출되지 않으므로 실사용 불가능한 해시 하나를 공유한다
    const memberPasswordHash = await bcrypt.hash(
      'not-a-real-login-demo-member',
      BCRYPT_COST,
    );
    const members: (typeof admin)[] = [];
    for (const m of FAKE_MEMBERS) {
      const user = await prisma.user.create({
        data: {
          teamId: team.id,
          email: `${m.name.toLowerCase()}@demo.match-mate.local`,
          passwordHash: memberPasswordHash,
          name: m.name,
          role: 'MEMBER',
          rating: m.rating,
          position: m.position,
        },
      });
      members.push(user);
    }
    // 18명 = admin(1) + 가짜 팀원(17)
    const allPlayers = [admin, ...members];
    console.log(`[seed] 팀원 ${allPlayers.length}명 생성 완료`);

    for (const cfg of PAST_MATCHES) {
      await seedPastMatch(prisma, team, allPlayers, momSecret, cfg);
    }
    await seedUpcomingMatch(prisma, team, allPlayers);
    await seedNextWeekMatch(prisma, team, allPlayers);
    await seedChat(prisma, team, allPlayers);
    await seedFeedback(prisma, team, admin.id);
    await seedDues(prisma, team, allPlayers);

    console.log('[seed] 완료 — admin/admin으로 로그인해 확인하세요.');
  } finally {
    await prisma.$disconnect();
  }
}

async function seedPastMatch(
  prisma: PrismaClient,
  team: { id: string; jerseys: Array<{ squad: string; colorHex: string }> },
  allPlayers: Array<{
    id: string;
    name: string;
    rating: 'S' | 'A' | 'B' | 'C';
    position: 'PIVO' | 'ALA' | 'FIXO' | 'GOLEIRO';
  }>,
  momSecret: string,
  cfg: (typeof PAST_MATCHES)[number],
) {
  console.log(
    `[seed] 지난 매치(${cfg.daysAgo}일 전, 분할·대진·MOM 완료) 생성 중...`,
  );
  const SPLIT_SEED = cfg.seed;
  const BRACKET_SEED = cfg.seed * 1000 + 1;
  const kickoffAt = kickoffOn(-cfg.daysAgo);
  const endedAt = new Date(kickoffAt.getTime() + 2 * 3_600_000);

  // 첫 인덱스(admin)는 항상 참석 — 데모 계정 화면이 빈 채로 시작하지 않게
  const absent = allPlayers.filter((_, i) => i > 0 && i % cfg.absentMod === 0);
  const absentIds = new Set(absent.map((p) => p.id));
  const attendees = allPlayers.filter((p) => !absentIds.has(p.id));

  const match = await prisma.match.create({
    data: {
      teamId: team.id,
      kickoffAt,
      status: 'FINISHED',
      venueName: '한강풋살파크',
      endedAt,
      momStatus: 'OPEN',
      squadCount: 3,
      splitSeed: BigInt(SPLIT_SEED),
      bracketSeed: BigInt(BRACKET_SEED),
      teamsVersion: 1,
    },
  });

  // 전원 참석 투표 + 체크인(첫 매치라 승률/출석 이력이 없어 축소추정이 전부 중앙값 근처다)
  await prisma.attendanceVote.createMany({
    data: allPlayers.map((p) => ({
      matchId: match.id,
      userId: p.id,
      status: absentIds.has(p.id) ? ('NOT_GOING' as const) : ('GOING' as const),
      guestCount: 0,
    })),
  });
  // 참석자 중 일부는 지각(킥오프 +10분) — 지각 집계가 0으로만 보이지 않게
  await prisma.attendanceCheck.createMany({
    data: attendees.map((p, i) => {
      const isLate = i % 6 === 5;
      return {
        matchId: match.id,
        userId: p.id,
        checkedAt: new Date(kickoffAt.getTime() + (isLate ? 10 * 60_000 : 0)),
        isLate,
        source: 'SELF' as const,
      };
    }),
  });

  // ── 밸런스 팀 분할(순수 함수 그대로 재사용 — 서비스 계층을 거치지 않고 결과만 저장) ──
  const splitPlayers = attendees.map((p) => ({
    id: p.id,
    kind: 'USER' as const,
    name: p.name,
    rating: p.rating,
    position: p.position,
    power: calcPlayerPower({
      rating: p.rating,
      wins: 0,
      games: 0,
      attended: 0,
      opportunities: 0,
    }),
  }));
  const split = splitTeams(splitPlayers, { teamCount: 3, seed: SPLIT_SEED });
  const jerseyBySquad = new Map(team.jerseys.map((j) => [j.squad, j.colorHex]));
  await prisma.teamAssignment.createMany({
    data: split.squads.flatMap((squad) =>
      squad.members.map((m) => ({
        matchId: match.id,
        userId: m.id,
        squad: squad.squad,
        jerseyColorHex: jerseyBySquad.get(squad.squad) ?? '#000000',
        powerSnapshot: m.power,
      })),
    ),
  });

  // ── 대진 6경기(2사이클) 결과 — generateSchedule을 그대로 따라가며 매번 다음 경기를 확정한다 ──
  const rng = mulberry32(BRACKET_SEED);
  const shuffledSquads = seededShuffle(['A', 'B', 'C'] as const, rng);
  const openingPair: [
    (typeof shuffledSquads)[number],
    (typeof shuffledSquads)[number],
  ] = [shuffledSquads[0], shuffledSquads[1]];
  const baseScores: Array<[number, number]> = [
    [3, 2],
    [1, 2],
    [2, 2],
    [4, 1],
    [2, 3],
    [1, 1],
  ];
  // 매치마다 결과가 달라 보이게 점수표를 돌린다
  const shift = cfg.daysAgo % baseScores.length;
  const sampleScores = [
    ...baseScores.slice(shift),
    ...baseScores.slice(0, shift),
  ];
  let results: PlayedGame[] = [];
  for (const [homeScore, awayScore] of sampleScores) {
    const { nextGame } = generateSchedule(results, {
      squadCount: 3,
      openingPair,
    });
    results = [
      ...results,
      {
        gameNo: nextGame.gameNo,
        squadHome: nextGame.home,
        squadAway: nextGame.away,
        homeScore,
        awayScore,
      },
    ];
  }
  const squadMembers = new Map(
    split.squads.map((sq) => [sq.squad, sq.members.map((m) => m.id)]),
  );
  await prisma.bracketGame.createMany({
    data: results.map((g) => ({
      matchId: match.id,
      gameNo: g.gameNo,
      squadHome: g.squadHome,
      squadAway: g.squadAway,
      homeScore: g.homeScore,
      awayScore: g.awayScore,
      winnerSquad:
        g.homeScore > g.awayScore
          ? g.squadHome
          : g.homeScore < g.awayScore
            ? g.squadAway
            : 'DRAW',
      playedAt: kickoffAt,
    })),
  });

  // 득점/도움 원장 — 스코어(homeScore/awayScore)가 GameGoal COUNT와 어긋나지 않게 같은 값에서 생성한다
  const savedGames = await prisma.bracketGame.findMany({
    where: { matchId: match.id },
  });
  const goalRng = mulberry32(BRACKET_SEED + 7);
  const goals = savedGames.flatMap((g) =>
    (
      [
        [g.squadHome, g.homeScore ?? 0],
        [g.squadAway, g.awayScore ?? 0],
      ] as const
    ).flatMap(([squad, count]) => {
      const roster = squadMembers.get(squad) ?? [];
      return Array.from({ length: count }, () => {
        const scorer = roster[Math.floor(goalRng() * roster.length)];
        const others = roster.filter((id) => id !== scorer);
        const assist =
          goalRng() < 0.6
            ? others[Math.floor(goalRng() * others.length)]
            : null;
        return {
          gameId: g.id,
          squad,
          scorerUserId: scorer,
          assistUserId: assist,
        };
      });
    }),
  );
  await prisma.gameGoal.createMany({ data: goals });

  // ── MOM 익명 투표 18표 + 개봉 완료(명확한 1위 — 공동 수상 케이스는 테스트가 이미 커버) ──
  const votePlan = buildVotePlan(
    attendees.length,
    cfg.momIdx,
    7,
    cfg.secondIdx,
    5,
  );
  await prisma.momVote.createMany({
    data: attendees.map((voter, i) => ({
      matchId: match.id,
      voterHash: computeMomVoterHash(momSecret, match.id, voter.id),
      targetId: attendees[votePlan[i]].id,
    })),
  });

  // MomAward에 넣을 득표수는 votePlan을 직접 세어서 쓴다 — 실제 momVote 행과 어긋나면
  // (버그로 하드코딩 값과 실제 분산 로직 결과가 달라지면) 시드 데이터 자체가 거짓말을 하게 된다.
  const voteCounts = new Map<number, number>();
  for (const targetIdx of votePlan) {
    voteCounts.set(targetIdx, (voteCounts.get(targetIdx) ?? 0) + 1);
  }
  const maxVoteCount = Math.max(...voteCounts.values());
  const winnerIndexes = [...voteCounts.entries()]
    .filter(([, count]) => count === maxVoteCount)
    .map(([idx]) => idx);

  const momRevealedAt = new Date(endedAt.getTime() + 5 * 60_000);
  await prisma.momAward.createMany({
    data: winnerIndexes.map((idx) => ({
      matchId: match.id,
      teamId: team.id,
      userId: attendees[idx].id,
      voteCount: maxVoteCount,
      awardedAt: momRevealedAt,
    })),
  });
  await prisma.match.update({
    where: { id: match.id },
    data: { momStatus: 'REVEALED', momRevealedAt },
  });
}

async function seedUpcomingMatch(
  prisma: PrismaClient,
  team: { id: string },
  allPlayers: Array<{ id: string }>,
) {
  console.log('[seed] 다가오는 매치(투표 일부) 생성 중...');
  const kickoffAt = kickoffOn(2);
  const match = await prisma.match.create({
    data: {
      teamId: team.id,
      kickoffAt,
      status: 'SCHEDULED',
      venueName: '한강풋살파크',
    },
  });

  // 참석 10 · 불참 3 · 미정 3 · 나머지(2명)는 투표 자체를 하지 않은 상태로 남긴다
  const going = allPlayers.slice(0, 10);
  const notGoing = allPlayers.slice(10, 13);
  const undecided = allPlayers.slice(13, 16);

  await prisma.attendanceVote.createMany({
    data: [
      ...going.map((p) => ({
        matchId: match.id,
        userId: p.id,
        status: 'GOING' as const,
        guestCount: 0,
      })),
      ...notGoing.map((p) => ({
        matchId: match.id,
        userId: p.id,
        status: 'NOT_GOING' as const,
        guestCount: 0,
      })),
      ...undecided.map((p) => ({
        matchId: match.id,
        userId: p.id,
        status: 'UNDECIDED' as const,
        guestCount: 0,
      })),
    ],
  });
}

async function seedNextWeekMatch(
  prisma: PrismaClient,
  team: { id: string },
  allPlayers: Array<{ id: string }>,
) {
  console.log('[seed] 다음 주 매치(투표 소수) 생성 중...');
  const match = await prisma.match.create({
    data: {
      teamId: team.id,
      kickoffAt: kickoffOn(9),
      status: 'SCHEDULED',
      venueName: '한강풋살파크',
    },
  });
  await prisma.attendanceVote.createMany({
    data: allPlayers.slice(0, 4).map((p) => ({
      matchId: match.id,
      userId: p.id,
      status: 'GOING' as const,
      guestCount: 0,
    })),
  });
}

async function seedChat(
  prisma: PrismaClient,
  team: { id: string },
  allPlayers: Array<{ id: string }>,
) {
  console.log('[seed] 채팅 샘플 생성 중...');
  await prisma.chatMessage.createMany({
    data: CHAT_SAMPLES.map(([authorIdx, hoursAgo, content]) => ({
      teamId: team.id,
      authorId: allPlayers[authorIdx].id,
      content,
      createdAt: new Date(Date.now() - hoursAgo * 3_600_000),
    })),
  });
}

async function seedFeedback(
  prisma: PrismaClient,
  team: { id: string },
  authorId: string,
) {
  console.log('[seed] 피드백 3건 생성 중...');
  await prisma.feedbackPost.createMany({
    data: [
      {
        teamId: team.id,
        authorId,
        title: '출석 체크 버튼이 너무 작아요',
        content: '경기 전 손이 안 보일 때 누르기 힘듭니다. 버튼을 키워주세요.',
        status: 'NEW',
      },
      {
        teamId: team.id,
        authorId,
        title: 'MOM 투표 마감 시간을 조금 더 늘려주세요',
        content: '경기 직후 정신없어서 30분이 짧게 느껴집니다.',
        status: 'IN_PROGRESS',
      },
      {
        teamId: team.id,
        authorId,
        title: '조끼 색 커스텀 기능 감사합니다',
        content: '팀 색이랑 맞춰서 쓸 수 있어 좋았어요.',
        status: 'DONE',
      },
    ],
  });
}

/**
 * F8 데모 — 최근 3개월치 회비 납부를 admin 포함 5명분 채운다(빈 그리드로 안 보이게).
 * 두 번째 팀원(데모01)은 임원진 할인 예외액(1.5만원)을 부여해 F8-2도 화면에서 확인되게 한다.
 */
async function seedDues(
  prisma: PrismaClient,
  team: { id: string },
  allPlayers: Array<{ id: string }>,
) {
  console.log('[seed] 회비 납부 샘플 생성 중...');
  const now = new Date();
  const recentMonths = Array.from({ length: 3 }, (_, i) => {
    const d = new Date(
      Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1),
    );
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`;
  });

  const secondMember = allPlayers[1];
  await prisma.user.update({
    where: { id: secondMember.id },
    data: { duesOverrideAmount: 15000 },
  });

  const payers = allPlayers.slice(0, 5);
  await prisma.duesPayment.createMany({
    data: payers.flatMap((p) =>
      recentMonths.map((yearMonth) => ({
        teamId: team.id,
        userId: p.id,
        yearMonth,
        amount: p.id === secondMember.id ? 15000 : 30000,
      })),
    ),
  });
}

main().catch((e: unknown) => {
  console.error('[seed] 실패:', e);
  process.exitCode = 1;
});
