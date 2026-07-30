import { defineConfig } from "tsup";

// NestJS(CJS)와 Vite(ESM)가 이 패키지를 동시에 소비하므로 두 포맷을 모두 뽑는다.
export default defineConfig({
  entry: ["src/index.ts"],
  format: ["esm", "cjs"],
  dts: true,
  sourcemap: true,
  clean: true,
  splitting: false,
  target: "es2022",
});
