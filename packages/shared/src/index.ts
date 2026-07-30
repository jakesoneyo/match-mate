/**
 * @match-mate/shared — 웹·API(·Phase 2 앱)가 공유하는 순수 함수 + Zod 스키마 + 타입.
 * DB·소켓·시간을 직접 다루지 않는다(NFR A-1). apps/api·apps/web은 이 패키지만 import한다.
 */

export * from "./types";
export * from "./constants";
export * from "./rng";

export * from "./balance/power";
export * from "./balance/team-count";
export * from "./balance/cost";
export * from "./balance/split";

export * from "./bracket/rules";
export * from "./bracket/schedule";

export * from "./schemas";
export * from "./socket-events";
