/**
 * 组件库构建配置：以 Vite lib 模式产出 ESM / CJS、独立样式与多 subpath 入口。
 * 复用约定：React 与 ReactDOM 由消费方通过 peerDependencies 提供，不打包进产物；
 * Tailwind 4 在构建期把编辑器与 UI 组件用到的工具类编译成单文件 styles.css，消费方无需配置 Tailwind。
 * 关键约束：入口键名须与 package.json 的 exports 逐项一致，改动任一处必须同步另一处；
 * 采用 .ts 扩展名以匹配 Vite 8 默认 native ESM config loader；ESM 产物中外部模块的 require 须在构建期转为 import。
 */
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { esmExternalRequirePlugin } from 'rolldown/plugins'
import { defineConfig } from 'vite'

export default defineConfig({
    plugins: [react(), tailwindcss()],
    resolve: {
        alias: {
            '@': resolve(import.meta.dirname, 'src'),
        },
    },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        target: 'es2022',
        sourcemap: false,
        lib: {
            entry: {
                index: resolve(import.meta.dirname, 'src/index.tsx'),
                core: resolve(import.meta.dirname, 'src/core/index.ts'),
                theme: resolve(import.meta.dirname, 'src/theme/index.ts'),
                plugins: resolve(import.meta.dirname, 'src/plugins/index.ts'),
                'adapters/vscode-webview': resolve(import.meta.dirname, 'src/adapters/vscode-webview/index.ts'),
                'adapters/browser': resolve(import.meta.dirname, 'src/adapters/browser/index.ts'),
            },
            formats: ['es', 'cjs'],
            fileName: (format, entryName) => `${entryName}.${format === 'es' ? 'js' : 'cjs'}`,
            cssFileName: 'styles',
        },
        rollupOptions: {
            plugins: [
                esmExternalRequirePlugin({
                    external: ['react', 'react-dom', 'react/jsx-runtime'],
                }),
            ],
        },
    },
})
