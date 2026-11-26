# Changelog

## 2026-11-26

- 参照 `silicon-rider-xiaonuo` 改造项目目录结构：
  - 将 `server/`、`shared/`、`web/` 统一收口至 `src/` 下；
  - 将 `shared/rules.test.ts` 迁移至 `tests/rules.test.ts`；
  - 将 `scripts/` 迁移并合并至 `tools/`，补充 `tools/mcp-landvalue.mjs`；
  - 将 `DESIGN.md`、`RULES.md` 迁移至 `docs/design.md`、`docs/rules.md`；
  - 新增 `configs/benchmark.json`、`runs/README.md`、`leaderboard/scores.md`、`AGENTS.md` 与 `CHANGELOG.md`；
  - 同步更新 `package.json`、`tsconfig.json`、`index.html`、`.gitignore`、`README.md` 及服务端路径引用。
