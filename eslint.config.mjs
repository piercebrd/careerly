import next from "eslint-config-next/core-web-vitals";
import types from "eslint-config-next/typescript";
import { defineConfig, globalIgnores } from "eslint/config";
export default defineConfig([
  ...next,
  ...types,
  globalIgnores([
    ".next/**",
    "next-env.d.ts",
    "playwright-report/**",
    "test-results/**",
  ]),
]);
