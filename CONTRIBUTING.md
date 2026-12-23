# 贡献指南

感谢参与 `@baiwanyi/mdeditor` 的建设。提交代码前请阅读以下约定。

## 开发环境

- Node.js 20+，包管理器统一使用 `pnpm`。
- 安装依赖：`pnpm install`。
- 全量校验：`pnpm run verify`（类型检查、Lint、单测、依赖审计、Prettier）。
- 构建产物：`pnpm run build`；示例页：`pnpm run example` 或 `pnpm run example:build`。

## 提交规范

- 提交信息采用 Conventional Commits：`feat:`、`fix:`、`docs:`、`refactor:`、`test:`、`chore:`。
- 类型前缀保留英文，冒号后的标题与正文使用中文。
- 一个提交只做一件事；涉及配置、主题、插件契约的改动需同时更新测试与 `docs/`。

## 代码约定

- 缩进 4 空格，单引号、无分号，文件末尾保留一个空行。
- 导入顺序遵循 `eslint.config.mjs` 的 `import-x/order`（builtin → external → internal → sibling → index → type），禁止 `eslint-disable`。
- 不使用 `any`、双重断言与已弃用 API；运行时校验使用显式类型守卫。
- 新增源文件需在文件首部写 3–8 行中文模块注释，说明职责、复用约定与关键约束。
- 内部模块与外部契约分层：宿主交互只经 `EditorHost`，纯逻辑放 `src/core`，扩展机制放 `src/plugins`。

## 测试要求

- 配置解析、主题解析、命令/事件/hook、插件生命周期的改动必须有单元测试。
- 交互组件改动需覆盖关键分支与取消/失败路径。
- 运行 `pnpm run verify` 并确保 0 error 后再提交。

## Pull Request 清单

- [ ] 已补充或更新对应测试，`pnpm run verify` 通过。
- [ ] 公开 API 或行为变更已更新 `README.md` 与 `docs/`。
- [ ] 不含与本次需求无关的重构或格式修改。
- [ ] 未引入未在 `package.json` 声明的依赖；未引入预发布版本依赖。
