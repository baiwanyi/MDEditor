/**
 * 单元测试配置：独立于库构建链路，不引入 React 与 Tailwind 插件。
 * 复用约定：别名与 tsconfig 保持一致（@ → src）；库本体与测试均不依赖 VSCode API。
 * 关键约束：默认环境为 node，需要 DOM 的用例在文件首行单独声明 @vitest-environment jsdom，
 * 避免纯逻辑用例意外拿到 window 而掩盖对浏览器 API 的错误依赖。
 */
import { fileURLToPath } from 'node:url'
import { defineConfig } from 'vitest/config'

const srcDir = fileURLToPath(new URL('./src', import.meta.url))

export default defineConfig({
    resolve: {
        alias: {
            '@': srcDir,
        },
    },
    test: {
        include: ['__tests__/**/*.test.{ts,tsx}'],
        exclude: ['**/node_modules/**', '**/dist/**'],
        environment: 'node',
        restoreMocks: true,
        fsModuleCache: false,
    },
})
