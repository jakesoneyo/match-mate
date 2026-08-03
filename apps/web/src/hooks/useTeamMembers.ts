/**
 * GET /teams/me/members — 팀 관리 화면(D-5)의 주 데이터이자, 매치 소켓 훅이 첫 투표자의
 * 이름을 채울 때 쓰는 보조 캐시이기도 하다(attendance:updated payload에는 name이 없다).
 */
import { useQuery } from "@tanstack/react-query";
import { api } from "../lib/api";
import type { TeamMember } from "../types/api";

export const TEAM_MEMBERS_KEY = ["team", "members"] as const;

export function useTeamMembers() {
  return useQuery({
    queryKey: TEAM_MEMBERS_KEY,
    queryFn: async () => {
      const { data } = await api.get<{ members: TeamMember[] }>(
        "/teams/me/members",
      );
      return data;
    },
    staleTime: 60_000,
  });
}
