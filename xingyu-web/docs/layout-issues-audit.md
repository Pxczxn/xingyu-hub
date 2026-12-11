# Xingyu-Web Layout 细节问题审查报告

> **审计快照（2026-12-09）**：本文记录当日静态布局审查和待议建议，不表示所有建议已批准或已实施。当前设计令牌与实际断点基线以 [设计系统 MASTER](../../docs/design-system/MASTER.md)（2026-12-11 核验）为准；在修改尺寸、断点或 token 前，应重新对照当前源码，不要直接复制附录中的建议 token。

> 生成时间: 2026-12-09  
> 审查范围: `src/components/layout/*`, `src/layouts/*`, `src/styles/*`, `tailwind.config.ts`

## 🎯 问题优先级说明

- **P0 - 阻塞**: 影响功能或可访问性的问题
- **P1 - 高**: 影响一致性和可维护性的问题
- **P2 - 中**: 代码质量和文档问题
- **P3 - 低**: 优化建议和潜在改进
- **❓ 待确认**: 需要进一步讨论的设计决策

---

## P1 - 高优先级：Token 使用不一致

### 1.1 Rail 相关尺寸硬编码

**位置**: `ArchetypeFrame.tsx`

**问题**:
```typescript
// 硬编码的 rail 宽度
const WITH_RAIL: Record<ColumnSkeleton, string> = {
  SK1: "...grid-cols-[..._220px]...",  // 应该用 var(--rail-medium)
  SK2: "...grid-cols-[..._320px]...",  // 320px 未在 token 中定义
  SK3: "...grid-cols-[..._280px]...",  // 应该用 var(--rail-wide)
  SK5: "...max-w-[880px] ...grid-cols-[..._220px]...",
  SK6: "...grid-cols-[..._300px]...",  // 应该用 var(--rail-info)
  SK7: "...grid-cols-[256px_...]...",  // 256px 未在 token 中定义
};
```

**对比 tokens.css**:
```css
--rail-narrow: 200px;
--rail-medium: 220px;
--rail-wide: 280px;
--rail-info: 300px;
--rail-comment: 360px;  /* 未被使用 */
```

**影响**: 
- 修改 rail 宽度需要同时改 token 和组件
- SK2 的 320px 和 SK7 的 256px 在 token 中缺失

**建议**:
1. 补充缺失的 token: `--rail-list: 320px`, `--rail-nav: 256px`
2. 修改 `WITH_RAIL` 使用 `var(--rail-*)` 而不是硬编码
3. 在 `tailwind.config.ts` 中扩展 `spacing` 映射这些值

---

### 1.2 Rail top 偏移不统一

**位置**: `ArchetypeFrame.tsx` vs `ReaderFrame.tsx` vs `SectionRail.tsx`

**问题**:
```typescript
// ArchetypeFrame.tsx - 硬编码
const RAIL_CLASS = cn(
  "min-[1440px]:sticky min-[1440px]:top-[calc(var(--shell-header-height)+2.5rem)]",
  //                                                                        ^^^^^^^ 硬编码
);

// ReaderFrame.tsx - 使用 token ✓
const RAIL_CLASS = cn(
  "min-[1440px]:top-[calc(var(--shell-header-height)+var(--space-rail-top))]",
  //                                                   ^^^^^^^^^^^^^^^^^^^^^ 正确
);

// SectionRail.tsx - 使用 token ✓
className={cn(
  "lg:top-[calc(var(--shell-header-height)+var(--space-rail-top))]",
);
```

**影响**: 
- `ArchetypeFrame` 和其他组件的 rail 偏移计算不一致
- 修改 `--space-rail-top` 时，`ArchetypeFrame` 不会跟随

**建议**: 
统一使用 `var(--space-rail-top)`

---

### 1.3 Rail gap 不统一

**位置**: `ArchetypeFrame.tsx` vs `ReaderFrame.tsx`

**问题**:
```typescript
// ArchetypeFrame.tsx - 固定 gap
SK1: "lg:grid lg:grid-cols-[...] lg:gap-8",  // 32px
SK2: "lg:grid lg:grid-cols-[...] lg:gap-6",  // 24px
SK3: "lg:grid lg:grid-cols-[...] lg:gap-6",  // 24px
SK5: "lg:grid lg:grid-cols-[...] lg:gap-6",  // 24px
SK6: "lg:grid lg:grid-cols-[...] lg:gap-6",  // 24px

// ReaderFrame.tsx - 动态 gap ✓
className="grid ... gap-[var(--space-rail-gap)] ..."
// --space-rail-gap: clamp(64px, 4.5vw, 96px)
```

**设计意图冲突**:
- `tokens.css` 定义了动态 rail gap: `clamp(64px, 4.5vw, 96px)`
- 注释说明："1440px 时 64px，2560px 时 96px"
- 但 `ArchetypeFrame` 用固定 24-32px

**建议**:
1. 确认设计意图：是否所有 rail 都应该用动态 gap？
2. 如果是，统一改为 `gap-[var(--space-rail-gap)]`
3. 如果不是，需要文档化为什么 `ReaderFrame` 特殊

---

## P2 - 中优先级：计算值不明确

### 2.1 SplitPane 高度计算的 magic number

**位置**: `SplitPane.tsx`

**问题**:
```typescript
className={cn(
  // 12rem = shell header (64px) + page padding + one breathing row
  "lg:grid lg:gap-6 lg:h-[calc(100vh-12rem)] lg:grid-rows-[minmax(0,1fr)]",
  //                                  ^^^^^ 这个 12rem 的组成不清楚
)}
```

**注释分析**:
- 注释说 "12rem = shell header (64px) + page padding + one breathing row"
- 但是：
  - `--shell-header-height: 4rem` (64px @ 16px root)
  - `.content-shell` 的 `md:py-8` = 上 2rem + 下 2rem
  - "breathing row" 是什么？

**响应式字号的影响**:
- 1440px+: root 变成 17px，header 变成 68px
- 1800px+: root 变成 18px，header 变成 72px
- 但 `12rem` 是固定的，所以实际剩余高度会变化

**建议**:
1. 使用 token 组合而不是 magic number:
   ```css
   calc(100vh - var(--shell-header-height) - var(--density-page-top) - var(--density-page-bottom))
   ```
2. 或者创建新 token: `--split-pane-offset: 12rem`
3. 文档化 "breathing row" 的具体含义和尺寸

---

### 2.2 ReaderFrame rail scroll 区域的 4rem

**位置**: `ReaderFrame.tsx`

**问题**:
```typescript
const RAIL_SCROLL_CLASS =
  "scrollbar-none min-[1440px]:max-h-[calc(100vh-var(--shell-header-height)-4rem)] ...";
  //                                                                           ^^^^ 这个 4rem 是什么？
```

**可能的组成**:
- `--space-rail-top: 2.5rem` (rail 的 sticky top 偏移)
- 额外 1.5rem 是底部空间？
- 或者是 `--space-rail-top` + 某个 padding？

**建议**:
明确这个 4rem 的计算，或改用 token 组合

---

### 2.3 globals.css 注释和代码不匹配

**位置**: `globals.css` ReaderFrame 相关注释

**问题**:
```css
/* top` must equal the rails' rest offset. `#main.content-shell` is
   `md:py-8` (globals.css), and the rails only appear at ≥1440, so that
   is 2.5rem under the sticky header. */
```

**分析**:
- 注释说 "`md:py-8` ... is 2.5rem"
- 但 `py-8` = 2rem (32px)，不是 2.5rem (40px)
- 应该是："`md:py-8` = 2rem, **但 rail 的 top 偏移统一为 2.5rem**"

**建议**:
修正注释，说明为什么 rail offset (2.5rem) 大于 content padding (2rem)

---

## P2 - 中优先级：Tailwind 配置缺失

### 3.1 Layout tokens 未映射到 Tailwind utilities

**问题**: `tokens.css` 定义了很多 layout 常量，但 `tailwind.config.ts` 没有映射

**tokens.css 中定义但未映射的值**:
```css
--rail-narrow: 200px;
--rail-medium: 220px;
--rail-wide: 280px;
--rail-info: 300px;
--rail-comment: 360px;
--space-rail-top: 2.5rem;
--space-rail-gap: clamp(64px, 4.5vw, 96px);
```

**当前只有这个被映射**:
```typescript
// tailwind.config.ts
maxWidth: {
  shell: 'var(--shell-max-width)'
}
```

**影响**:
- 不能直接用 `w-rail-medium` 这样的 utility
- 只能用 `w-[var(--rail-medium)]` 或 `w-[220px]`
- 前者冗长，后者失去 token 的好处

**建议**:
在 `tailwind.config.ts` 中扩展：
```typescript
extend: {
  spacing: {
    'rail-narrow': 'var(--rail-narrow)',
    'rail-medium': 'var(--rail-medium)',
    'rail-wide': 'var(--rail-wide)',
    'rail-info': 'var(--rail-info)',
    'rail-comment': 'var(--rail-comment)',
    'rail-top': 'var(--space-rail-top)',
  },
  gap: {
    'rail': 'var(--space-rail-gap)',
  }
}
```

---

### 3.2 响应式断点不统一

**问题**: tokens 定义的断点和实际使用不匹配

**tokens.css**:
```css
--breakpoint-sm: 640px;
--breakpoint-md: 768px;
--breakpoint-lg: 1024px;
--breakpoint-xl: 1440px;  /* ← 注意这里 */
--breakpoint-2xl: 1920px;
```

**Tailwind 默认**:
- `xl: 1280px` (不是 1440px)

**实际使用**:
- `ReaderFrame`: `min-[1440px]:`（自定义）
- `ArchetypeFrame`: `lg:` (1024px) 和 `min-[1176px]:`（settings 特殊）
- `SectionRail`: `lg:` (1024px)

**建议**:
1. 在 `tailwind.config.ts` 中覆盖 `xl` 为 1440px
2. 或者创建自定义断点 `xxl: 1440px`
3. 统一使用 Tailwind 断点而不是 `min-[1440px]:`

---

## P3 - 低优先级：代码质量

### 4.1 AppLayout 搜索框样式冗余

**位置**: `AppLayout.tsx`

**问题**:
```typescript
<SearchForm 
  className="... w-[clamp(240px,35vw,480px)] max-w-[480px] ..."
  //              ^^^^^^^^^^^^^^^^^^^^^^^^^^^ 最大值是 480px
  //                                          ^^^^^^^^^^^^^ 重复了
/>
```

**建议**: 
移除 `max-w-[480px]`，clamp 已经定义了最大值

---

### 4.2 过时或不清楚的注释

**位置**: 多处

**问题列表**:

1. `SplitPane.tsx:L18-19`:
   ```typescript
   // 12rem = shell header (64px) + page padding + one breathing row
   ```
   "breathing row" 的概念未定义

2. `ArchetypeFrame.tsx:L66-71`:
   ```typescript
   /* SK5's rail is a LATER addition (2026-11-10) and it is what R=错 returned to... */
   ```
   过长的历史背景注释，建议移到文档

3. `globals.css:L49`:
   ```css
   /* 2.5rem under the sticky header. Previously 2rem, unified to 2.5rem */
   ```
   "Previously 2rem" 的历史信息可以移除

**建议**:
清理过时注释，把重要的设计决策移到独立文档

---

## ❓ 待确认：设计决策

### 5.1 BleedBand 的负 margin 是否需要变量化？

**位置**: `BleedBand.tsx`

**当前实现**:
```typescript
className={cn(
  "-mx-4 md:-mx-6",  // 对应 .content-shell 的 px-4 md:px-6
)}
```

**问题**:
- 这个负 margin 必须精确匹配 `.content-shell` 的 padding
- 如果修改 `.content-shell` padding，这里也要改
- 但这是 bleed 的本质：抵消父容器 padding

**选项**:
1. 保持硬编码（当前）- 简单直接，依赖明确
2. 创建 CSS 变量 `--content-shell-padding-x` - 更灵活但增加复杂度
3. 用 CSS Grid subgrid - 未来方案，浏览器支持有限

**建议**: 保持当前方案，但在 `.content-shell` 上方添加注释说明和 `BleedBand` 的关系

---

### 5.2 ReaderFrame rail 为什么隐藏滚动条？

**位置**: `ReaderFrame.tsx`

**代码**:
```typescript
const RAIL_SCROLL_CLASS = "scrollbar-none min-[1440px]:max-h-[...] ...";
//                        ^^^^^^^^^^^^^^^ 为什么隐藏？
```

**对比**:
- `globals.css` 中有详细的 dialog 内滚动条美化
- 为什么 rail 不用美化后的滚动条，而是完全隐藏？

**可能原因**:
1. 设计要求 rail 看起来像静态内容
2. rail 内容通常不超过可视高度
3. 隐藏滚动条让布局更干净

**建议**: 确认设计意图并文档化

---

### 5.3 CanvasFrame 的自定义变量 --xy-editor-toolbar-h

**位置**: `CanvasFrame.tsx`

**代码**:
```typescript
top-[calc(var(--shell-header-height)+var(--xy-editor-toolbar-h,0px))]
//                                       ^^^^^^^^^^^^^^^^^^^^^^^ 这是哪里定义的？
```

**问题**:
- 注释说 "0px when the page does not set one"
- 这看起来是页面级的变量
- 但这个变量在哪里定义？
- 是不是应该在 `tokens.css` 中至少声明一下默认值？

**建议**:
1. 在 `tokens.css` 中添加：
   ```css
   --xy-editor-toolbar-h: 0px; /* 编辑器页面可覆盖 */
   ```
2. 文档化这个变量的使用场景和覆盖方式

---

### 5.4 密度层级的应用范围

**问题**: 密度层级定义了，但很多组件还在用硬编码 spacing

**当前状态**:
- `ArchetypeFrame` 应用密度 class 到内容
- 但很多具体组件（`BleedBand`, `TableFrame` 等）的 padding 还是硬编码

**硬编码示例**:
```typescript
// BleedBand.tsx
contentClassName: "px-4 py-10 md:px-6 md:py-12"

// TableFrame.tsx
toolbar: "px-4 py-3"
emptyState: "px-4 py-10"
```

**问题**:
- 这些值应该用密度 token 吗？
- 还是某些组件就是固定 spacing？
- 需要明确哪些地方应该响应密度，哪些不应该

**建议**: 制定明确的"密度层级应用指南"

---

## 📊 问题统计

| 优先级 | 确定问题 | 待确认问题 | 总计 |
|--------|---------|-----------|------|
| P0     | 0       | 0         | 0    |
| P1     | 3       | 0         | 3    |
| P2     | 5       | 0         | 5    |
| P3     | 2       | 0         | 2    |
| 待确认 | 0       | 5         | 5    |
| **总计** | **10** | **5**     | **15** |

---

## 🔧 修复建议优先级

### 阶段一（立即修复）
1. **Rail 相关 token 使用统一化**
   - 修复 `ArchetypeFrame` 的 token 使用
   - 补充缺失的 rail 宽度 token
   - 统一 rail gap 策略

### 阶段二（短期优化）
2. **计算值明确化**
   - 替换 `SplitPane` 的 12rem magic number
   - 明确 `ReaderFrame` rail scroll 的 4rem
   - 修正注释中的不匹配

3. **Tailwind 配置补充**
   - 映射 layout tokens 到 utilities
   - 统一响应式断点策略

### 阶段三（长期完善）
4. **设计决策文档化**
   - 创建 `docs/layout-design-decisions.md`
   - 记录所有待确认问题的决策结果
   - 建立密度层级应用指南

5. **代码清理**
   - 移除过时注释
   - 优化冗余代码
   - 补充缺失的文档

---

## 📝 附录：需要补充的 tokens

```css
/* 建议添加到 tokens.css */

/* Rail 宽度（补充缺失的） */
--rail-list: 320px;        /* SK4 list 列 */
--rail-nav: 256px;         /* SK7 导航列 */

/* 编辑器相关（文档化默认值） */
--xy-editor-toolbar-h: 0px;  /* 编辑器工具栏高度，页面可覆盖 */

/* SplitPane 相关（如果采用 token 方案） */
--split-pane-offset: 12rem;  /* SplitPane 高度偏移 */
```

---

## 🔍 Review Checklist

修复完成后检查：

- [ ] 所有 rail 相关尺寸使用 token
- [ ] 所有 magic number 被替换或文档化
- [ ] `tailwind.config.ts` 映射了所有必要的 layout tokens
- [ ] 注释和代码保持一致
- [ ] 所有待确认问题有明确决策并文档化
- [ ] 创建了设计决策文档
- [ ] 运行测试确保没有回归
