/**
 * 全功能示例页构建配置：以源码别名直连编辑器库并产出单文件 HTML。
 * 复用约定：复用根目录的 React 与 Tailwind 插件，示例页不额外安装依赖；
 * 构建结束时把生成的 JS/CSS 内联进 index.html，便于直接双击打开验证。
 * 关键约束：产物目录为 examples/dist，内联插件只处理本示例的构建产物，不改动库产物 dist。
 */
import { readFileSync, rmSync, writeFileSync } from 'node:fs'
import { resolve } from 'node:path'
import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vite'
import type { Plugin } from 'vite'

/** 将构建产出的脚本与样式内联进 HTML，形成自包含示例页面 */
function inlineExampleAssets(): Plugin {
    return {
        name: 'inline-example-assets',
        apply: 'build',
        closeBundle(): void {
            const outDir = resolve(import.meta.dirname, 'dist')
            const htmlPath = resolve(outDir, 'index.html')
            let html = readFileSync(htmlPath, 'utf8')
            html = html.replace(
                /<script[^>]+src="([^"]+\.js)"[^>]*><\/script>/gu,
                (_match: string, src: string): string => {
                    const code = readFileSync(resolve(outDir, src), 'utf8')
                    return `<script type="module">\n${code.replace(/<\/script>/giu, '<\\/script>')}\n</script>`
                },
            )
            html = html.replace(/<link[^>]+href="([^"]+\.css)"[^>]*\/?>/gu, (_match: string, href: string): string => {
                const css = readFileSync(resolve(outDir, href), 'utf8')
                return `<style>\n${css.replace(/<\/style>/giu, '<\\/style>')}\n</style>`
            })
            writeFileSync(htmlPath, html, 'utf8')
            rmSync(resolve(outDir, 'assets'), { recursive: true, force: true })
        },
    }
}

export default defineConfig({
    root: import.meta.dirname,
    base: './',
    plugins: [react(), tailwindcss(), inlineExampleAssets()],
    resolve: {
        alias: {
            '@': resolve(import.meta.dirname, '../src'),
        },
    },
    build: {
        outDir: 'dist',
        emptyOutDir: true,
        cssCodeSplit: false,
        target: 'es2022',
        rolldownOptions: {
            output: {
                codeSplitting: false,
            },
        },
    },
})
