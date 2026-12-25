# 主题与样式

> 编辑器样式限定在 `.md-editor-root` 作用域内，视觉令牌通过 `--md-editor-*` CSS 变量注入，支持主题定义、CSS 与 `style` 三种定制方式。

## 目录

- [概述](#概述)
- [令牌清单](#令牌清单)
- [变量回退链](#变量回退链)
- [方式一：注册并切换自定义主题](#方式一注册并切换自定义主题)
- [方式二：通过 CSS 覆盖](#方式二通过-css-覆盖)
- [方式三：通过 style 覆盖变量](#方式三通过-style-覆盖变量)
- [根节点契约](#根节点契约)
- [注意事项](#注意事项)
- [相关文档](#相关文档)

## 概述

`ThemeTokens` 字段与 `--md-editor-*` CSS 变量一一对应，内置 light / dark 令牌可从 `@baiwanyi/mdeditor` 或 `@baiwanyi/mdeditor/theme` 导入（`LIGHT_THEME_TOKENS`、`DARK_THEME_TOKENS`、`THEME_TOKEN_KEYS`）。默认样式与 `editor.css` 已合并于 `@baiwanyi/mdeditor/styles.css`，仅需引入这一个样式文件。

## 令牌清单

| 令牌字段 | CSS 变量 | 浅色默认 | 深色默认 |
| --- | --- | --- | --- |
| `background` | `--md-editor-background` | `#ffffff` | `#1f1f1f` |
| `foreground` | `--md-editor-foreground` | `#1f2328` | `#cccccc` |
| `card` | `--md-editor-card` | `#f6f8fa` | `#252526` |
| `cardForeground` | `--md-editor-card-foreground` | `#1f2328` | `#cccccc` |
| `popover` | `--md-editor-popover` | `#f6f8fa` | `#252526` |
| `popoverForeground` | `--md-editor-popover-foreground` | `#1f2328` | `#cccccc` |
| `primary` | `--md-editor-primary` | `#0969da` | `#0078d4` |
| `primaryForeground` | `--md-editor-primary-foreground` | `#ffffff` | `#ffffff` |
| `primaryHover` | `--md-editor-primary-hover` | `#0550ae` | `#026ec1` |
| `secondary` | `--md-editor-secondary` | `#eaeef2` | `#3a3d41` |
| `secondaryForeground` | `--md-editor-secondary-foreground` | `#1f2328` | `#ffffff` |
| `muted` | `--md-editor-muted` | `rgb(175 184 193 / 20%)` | `rgb(255 255 255 / 8%)` |
| `mutedForeground` | `--md-editor-muted-foreground` | `#59636e` | `#9d9d9d` |
| `accent` | `--md-editor-accent` | `rgb(175 184 193 / 20%)` | `rgb(255 255 255 / 8%)` |
| `accentForeground` | `--md-editor-accent-foreground` | `#1f2328` | `#cccccc` |
| `destructive` | `--md-editor-destructive` | `#cf222e` | `#f48771` |
| `border` | `--md-editor-border` | `rgb(175 184 193 / 40%)` | `rgb(128 128 128 / 35%)` |
| `input` | `--md-editor-input` | `rgb(175 184 193 / 40%)` | `rgb(128 128 128 / 35%)` |
| `inputBackground` | `--md-editor-input-background` | `#ffffff` | `#3c3c3c` |
| `placeholder` | `--md-editor-placeholder` | `#818b98` | `#9d9d9d` |
| `ring` | `--md-editor-ring` | `#0969da` | `#007fd4` |
| `codeBackground` | `--md-editor-code-background` | `rgb(175 184 193 / 15%)` | `rgb(255 255 255 / 6%)` |
| `quoteBackground` | `--md-editor-quote-background` | `rgb(175 184 193 / 10%)` | `rgb(255 255 255 / 5%)` |
| `quoteBorder` | `--md-editor-quote-border` | `rgb(175 184 193 / 40%)` | `rgb(128 128 128 / 35%)` |
| `link` | `--md-editor-link` | `#0969da` | `#4daafc` |
| `widgetShadow` | `--md-editor-widget-shadow` | `0 2px 8px rgb(0 0 0 / 16%)` | `0 2px 8px rgb(0 0 0 / 36%)` |
| `fontFamily` | `--md-editor-font-family` | `sans-serif` | `sans-serif` |
| `fontCode` | `--md-editor-font-code` | `monospace` | `monospace` |
| `fontSize` | `--md-editor-font-size` | `13px` | `13px` |

## 变量回退链

CSS 中 `--background`、`--primary` 等内部变量会继续读取 `--md-editor-*` 并按 `--vscode-*` 回退，因此：

- 设置了 `--md-editor-*` 时优先使用主题值；
- 未设置时优先继承宿主注入的 `--vscode-*`；
- 两者都没有时使用内置回退值。

## 方式一：注册并切换自定义主题

```tsx
const options = {
    host,
    theme: 'brand',
    themes: {
        brand: {
            base: 'light',
            tokens: {
                primary: '#7c3aed',
                primaryHover: '#6d28d9',
                link: '#7c3aed',
                ring: '#7c3aed',
                border: 'rgb(124 58 237 / 25%)',
            },
        },
    },
}
```

- `base` 缺省为 `light`；`base: 'dark'` 时根节点追加 `dark` 类并继承深色内置令牌。
- `tokens` 只写需要覆盖的字段，其余继承 `base`。
- 实例方法 `setTheme('brand')` / `setTheme('dark')` 可在运行期切换；切换只更新根节点变量与类名，不重建编辑器。
- 也可直接传内联主题对象：`theme: { base: 'dark', tokens: { primary: '#ff7a00' } }`。
- 注册名称不能与内置名 `light`、`dark`、`auto` 冲突。

## 方式二：通过 CSS 覆盖

保持 `theme` 为内置值，直接在宿主样式表中覆盖变量或组件选择器：

```css
.editor-brand .md-editor-root {
    --md-editor-primary: #7c3aed;
    --md-editor-link: #7c3aed;
    --md-editor-font-size: 14px;
}
```

也可以使用 `className` 标记实例：

```tsx
<MarkdownEditor options={{ host, className: 'editor-brand' }} />
```

注意根节点内联变量由主题解析结果写入，若要覆盖主题变量请用更高优先级（如 `!important`）或改为修改主题 `tokens`；`className` 适合覆盖布局、圆角、间距等非令牌样式。

## 方式三：通过 style 覆盖变量

`options.style` 会与主题变量合并，且在主题变量之后展开：

```tsx
<MarkdownEditor
    options={{
        host,
        style: {
            '--md-editor-primary': '#0f766e',
            '--md-editor-radius': '4px',
            backgroundColor: '#fafafa',
        } as React.CSSProperties,
    }}
/>
```

`style` 中的变量优先级最高；未声明的变量仍由主题输出。

## 根节点契约

- 类名：`md-editor-root`，深色基底追加 `dark`，再拼接 `options.className`。
- 属性：`data-md-editor-theme="<主题名或解析后的 light/dark>"`。
- 变量：全部 29 个 `--md-editor-*` 内联写入根元素。
- 样式入口：仅需引入 `@baiwanyi/mdeditor/styles.css`；默认样式与 `editor.css` 已合并于该文件。
- 宿主主题跟随：`theme: 'auto'` 按 `body[data-vscode-theme-kind]` → `html`/`body` 的 `color-scheme` → `html`/`body` 的 `dark` 类 → 系统 `prefers-color-scheme` 判定深浅，并监听宿主 `class`、`style` 与 `data-vscode-theme-kind` 变化。

## 注意事项

- 主题解析结果以根节点内联变量写入，因此外部样式表直接覆盖同名变量时优先级低于主题内联值。
- 主题令牌与样式均不写 `body` / `:root`，多实例可各自使用不同主题而互不影响。
- 主题校验与解析函数可从 `@baiwanyi/mdeditor/theme` 导入，详见 [API 参考](./api.md#主题与配置工具)。

## 相关文档

- [配置项](./options.md) — `theme`、`themes`、`className` 与 `style` 字段说明
- [API 参考](./api.md) — `resolveTheme` 与句柄 `setTheme`
- [架构设计](./architecture.md) — 主题解析与样式隔离设计
- [README](../README.md) — 项目概览与快速开始

---

| 上一篇 | 下一篇 |
| --- | --- |
| [配置项](./options.md) | [扩展机制](./extending.md) |
