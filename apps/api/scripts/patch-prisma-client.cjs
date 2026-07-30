/**
 * `prisma generate`(provider "prisma-client") 직후 항상 실행한다.
 *
 * 왜 필요한가: Prisma 7의 TS 소스 생성기는 `globalThis.__dirname`을 채우려고
 * `import.meta.url`을 무조건 내보낸다(ESM 전제). 이 프로젝트는 Nest 기본 빌드(tsc, CJS)를
 * 쓰므로 `import.meta`는 파싱 단계에서 SyntaxError로 죽는다 — 이 파일이 그 한 줄만
 * CJS에서 네이티브로 이미 존재하는 `__dirname`을 쓰도록 치환한다.
 * gitignore된 생성물이라 `prisma generate`를 다시 돌릴 때마다 이 스크립트도 같이 돈다.
 */
const fs = require("node:fs");
const path = require("node:path");

const CLIENT_TS = path.join(__dirname, "..", "src", "generated", "prisma", "client.ts");

const BROKEN = "globalThis['__dirname'] = path.dirname(fileURLToPath(import.meta.url))";
const FIXED = "if (typeof globalThis.__dirname === 'undefined') { globalThis.__dirname = __dirname; }";

function main() {
  if (!fs.existsSync(CLIENT_TS)) {
    console.warn(`[patch-prisma-client] ${CLIENT_TS} 없음 — prisma generate가 먼저 실행됐는지 확인하세요.`);
    return;
  }
  const original = fs.readFileSync(CLIENT_TS, "utf8");
  if (!original.includes(BROKEN)) {
    if (original.includes(FIXED)) {
      console.log("[patch-prisma-client] 이미 패치됨 — 스킵");
      return;
    }
    console.warn("[patch-prisma-client] 예상한 import.meta.url 라인을 찾지 못했습니다 — Prisma 버전이 바뀌었을 수 있습니다.");
    return;
  }
  fs.writeFileSync(CLIENT_TS, original.replace(BROKEN, FIXED));
  console.log("[patch-prisma-client] import.meta.url → CJS 네이티브 __dirname으로 패치 완료");
}

main();
