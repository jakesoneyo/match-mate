// pnpm 모노레포 워크스페이스 심링크(@match-mate/shared)를 Metro가 기본으로는 못 찾는다 —
// 심링크 해석 활성화 + 모노레포 루트를 watchFolders에 추가하는 게 표준 우회법이다.
const { getDefaultConfig } = require("expo/metro-config");
const path = require("node:path");

const projectRoot = __dirname;
const monorepoRoot = path.resolve(projectRoot, "../..");

const config = getDefaultConfig(projectRoot);

// pnpm은 각 패키지 안에 자신의 의존성만 보이는 전용 node_modules(.pnpm 스토어로 심링크)를
// 만든다 — nodeModulesPaths를 직접 좁히거나 계층 탐색을 끄면 그 중첩 심링크 체인을 못 따라가
// `expo-modules-core` 같은 2차 의존성 해석이 깨진다. 심링크 해석만 켜고 나머지는 기본값(계층
// 탐색 유지)에 맡기는 게 pnpm 모노레포 + Metro의 실제로 동작하는 조합이다.
config.watchFolders = [monorepoRoot];
config.resolver.unstable_enableSymlinks = true;

module.exports = config;
