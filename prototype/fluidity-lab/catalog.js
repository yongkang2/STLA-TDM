(function (global) {
  'use strict';

  const Lab = (global.FluidityLab = global.FluidityLab || {});

  /**
   * 12 focused interactive experience scenarios
   */
  Lab.SCENARIOS = [
    { id: 'sc-01', num: '01', name: '全局按钮与微交互', flIds: ['FL-009'], desc: 'Hover / PointerDown / Pressed / Release / 移出取消 / 图标与工具栏按钮 / 提交完成态' },
    { id: 'sc-02', num: '02', name: '侧边栏与项目拖拽排序', flIds: ['FL-004', 'FL-002', 'FL-010'], desc: '238px↔64px 折叠展开、拖拽调宽、选中高亮连续滑行、项目 1:1 实体拖拽排序' },
    { id: 'sc-03', num: '03', name: '顶部导航与工具栏', flIds: ['FL-003', 'FL-007'], desc: '面包屑切换、工具栏连续悬停与 Tooltip 温热态、滚动材质协同变化' },
    { id: 'sc-04', num: '04', name: '抽屉与中途打断实验室', flIds: ['FL-005', 'FL-011'], desc: '打开/关闭/中途反向/实时位移与速度示波器、遮罩透传、抽屉内 Tab 连续切换' },
    { id: 'sc-05', num: '05', name: '弹窗、菜单与 Toast 队列', flIds: ['FL-005', 'FL-013', 'FL-014'], desc: 'Modal / Dropdown / Popover / 四象限右键菜单锚点 / Toast 弹簧补位队列' },
    { id: 'sc-06', num: '06', name: '页面导航与空间连续性', flIds: ['FL-006', 'FL-015', 'FL-019', 'FL-020'], desc: '概览日历与卡片→项目页持久化框架、返回滚动恢复、共享元素过渡' },
    { id: 'sc-07', num: '07', name: '表格与大数据量性能实验', flIds: ['FL-001', 'FL-002', 'FL-012'], desc: '50/200/1000/10000 行真实对比、固定表头与列投影、列宽拖拽、增删排序筛选' },
    { id: 'sc-08', num: '08', name: '表单控件与校验反馈', flIds: ['FL-009', 'FL-011'], desc: 'Input / Select / Checkbox / Switch / DatePicker / Segmented / 失焦校验与轻抖定位' },
    { id: 'sc-09', num: '09', name: '项目文件管理与拖拽上传', flIds: ['FL-013', 'FL-018', 'FL-017'], desc: '文件夹树切换、多选底部玻璃栏、文件拖入材质成形、上传进度/完成/失败重试' },
    { id: 'sc-10', num: '10', name: '搜索体验与快速连查', flIds: ['FL-011', 'FL-013', 'FL-017'], desc: '聚焦最近搜索浮层、300ms 防抖与即时清空、All/Records/Files 连续滑块、防旧请求覆盖' },
    { id: 'sc-11', num: '11', name: '状态反馈与慢速 SMB 模拟', flIds: ['FL-008', 'FL-014', 'FL-017', 'FL-016'], desc: '可调 0~1500ms 延迟、300ms 骨架屏、Updating 防闪烁、团队成员展开、BrandScene Canvas' },
    { id: 'sc-12', num: '12', name: 'Liquid Glass 材质与光学', flIds: ['FL-007'], desc: '多层玻璃对比、动态滚动透明度、1px 边缘高光、实时参数滑块、对比度与降级模式' },
  ];

  /**
   * 4 end-to-end integrated workflows
   */
  Lab.WORKFLOWS = [
    { id: 'wf-1', num: '流程一', name: '台账 → 搜索 → 抽屉编辑 → 保存返回', steps: ['进入项目', '查看试验台账', '搜索记录', '打开详情抽屉', '切换 Tab', '编辑保存', '返回台账'] },
    { id: 'wf-2', num: '流程二', name: '切项目 → 文件树 → 多选 → 拖入上传', steps: ['切换项目', '进入项目文件', '打开文件夹', '多选文件', '拖入新文件', '上传完成', '返回目录'] },
    { id: 'wf-3', num: '流程三', name: '侧边栏排序 → 切项目 → 收起 → 调列宽', steps: ['展开侧边栏', '拖拽项目排序', '切换项目', '收起侧边栏', '拖拽调整列宽', '查看记录'] },
    { id: 'wf-4', num: '流程四', name: '进入设置 → 切面板 → 修改 → 确认弹窗', steps: ['打开设置', '切换设置面板', '修改通知选项', '打开确认弹窗', '保存生效', '返回工作区'] },
  ];

  /**
   * Complete 20 FL items from Phase 1 Audit Report (zero omissions)
   */
  Lab.FL_ITEMS = [
    {
      id: 'FL-001', priority: 'P0', category: 'perf-exp', scenarioId: 'sc-07',
      name: '重构 useListMotion，消除同步布局与游离 DOM 克隆风暴',
      component: 'ExperimentsPanel / ResourcesPanel / motion.ts',
      currentProblem: 'useLayoutEffect 无依赖数组，每次渲染都对所有行/单元格调用 getBoundingClientRect() 并深拷贝整行，导致 CDP 节点飙升至 34,446（存活 DOM 的 39 倍）。',
      improvement: '按 rowKeys 签名触发；移除预克隆；仅对视口内发生位移的行做 WAAPI FLIP。',
      recommendedReason: '零视觉破坏、P0 最大主线程减负，直接消除台账与文件页的隐形顿挫与内存堆积。',
      perfCost: '极低（净降低 80%+ 节点与 90%+ 回流）', devDifficulty: '中', archChange: true, vdConflict: '无冲突',
      paramsSchema: [
        { key: 'duration', label: '行补位时长 (ms)', type: 'range', min: 80, max: 350, step: 10 },
        { key: 'fadeDelay', label: '新增行淡入延迟 (ms)', type: 'range', min: 0, max: 120, step: 10 },
        { key: 'viewportOnly', label: '仅计算视口可见行', type: 'select', options: ['off', 'on'] },
      ],
      variants: {
        A: { label: '当前：每次渲染全量克隆 + 200ms', duration: 200, fadeDelay: 60, viewportOnly: 'off', easing: 'cubic-bezier(.2,.78,.28,1)' },
        B: { label: '推荐：按变更触发 + 视口裁剪 170ms', duration: 170, fadeDelay: 40, viewportOnly: 'on', easing: 'cubic-bezier(0.22, 1, 0.36, 1)' },
        C: { label: '极致：物理弹簧视口 FLIP (0.20s)', duration: 200, fadeDelay: 30, viewportOnly: 'on', response: 0.20, dampingRatio: 1.0 },
      },
    },
    {
      id: 'FL-002', priority: 'P0', category: 'perf-exp', scenarioId: 'sc-07',
      name: '侧边栏与表格列宽拖拽去 setState 化，实现 1:1 零延迟跟手',
      component: 'SidebarResize / TableColumns / AppShell',
      currentProblem: 'pointermove 每次触发顶层 React setState，侧边栏拖拽 52 步耗 1,456ms 主线程（126 次 Layout / 259 次 Style Recalc）。',
      improvement: 'rAF 合帧直接写 CSS 变量 / 列标尺或 <col> 宽度，pointerup 才提交 React State；边界增加柔和阻力。',
      recommendedReason: '拖拽主线程耗时降低 90%+，在普通办公本上也能 1:1 紧贴光标。',
      perfCost: '极低（拖拽期 React 渲染降至 0 次）', devDifficulty: '中', archChange: true, vdConflict: '无冲突',
      paramsSchema: [
        { key: 'mode', label: '拖拽更新策略', type: 'select', options: ['react-state', 'guide-line', 'direct-dom-rubberband'] },
        { key: 'rubberband', label: '边界阻尼系数', type: 'range', min: 0, max: 0.8, step: 0.05 },
      ],
      variants: {
        A: { label: '当前：每帧 setState 整表/整页重渲染', mode: 'react-state', rubberband: 0 },
        B: { label: '推荐：rAF 标尺/CSS变量直写 + 释放提交', mode: 'guide-line', rubberband: 0.25 },
        C: { label: '极致：1:1 <col>/CSS直写 + 苹果边界阻尼回弹', mode: 'direct-dom-rubberband', rubberband: 0.55 },
      },
    },
    {
      id: 'FL-003', priority: 'P0', category: 'interactive', scenarioId: 'sc-03',
      name: '重构 TruncationTips，消除 pointerover 全文档同步布局与闪烁',
      component: 'TruncationTips / motion.css',
      currentProblem: '鼠标扫过任意元素时同步遍历最多 40 个子孙节点查 scrollWidth + getComputedStyle，造成卡顿且 0ms 瞬闪乱跳。',
      improvement: '缩小事件委托范围；引入 macOS 350ms 悬停意图 + 80ms 连续悬停温热态 + 110ms 轻柔合成入场。',
      recommendedReason: '根治高频滑鼠卡顿与工具栏扫过闪烁，兼顾性能与 macOS 沉稳质感。',
      perfCost: '极低（扫过表格 0 次布局读取）', devDifficulty: '低', archChange: false, vdConflict: '无冲突（满足 VD-048/080）',
      paramsSchema: [
        { key: 'enterDelay', label: '首次悬停延迟 (ms)', type: 'range', min: 0, max: 600, step: 25 },
        { key: 'warmupDelay', label: '连续悬停温热延迟 (ms)', type: 'range', min: 0, max: 300, step: 10 },
        { key: 'duration', label: '入场淡入时长 (ms)', type: 'range', min: 0, max: 240, step: 10 },
        { key: 'translation', label: '入场微位移 (px)', type: 'range', min: 0, max: 10, step: 1 },
      ],
      variants: {
        A: { label: '当前：0ms 立即闪现、无过渡、全树同步探测', enterDelay: 0, warmupDelay: 0, duration: 0, translation: 0 },
        B: { label: '推荐：350ms 意图延迟 + 80ms 温热 + 110ms 淡入', enterDelay: 350, warmupDelay: 80, duration: 110, translation: 4 },
        C: { label: '极致：320ms 意图 + 50ms 连续滑动接力弹簧提示', enterDelay: 320, warmupDelay: 50, duration: 130, translation: 5, springFollow: true },
      },
    },
    {
      id: 'FL-004', priority: 'P0', category: 'combined', scenarioId: 'sc-02',
      name: '重构侧边栏折叠/展开与 NavigationHighlight，消除逐帧全页回流',
      component: 'AppShell / NavigationHighlight / index.css',
      currentProblem: '折叠时逐帧动画化 width/margin/padding 触发 130 次 Layout 与 217 次 Recalc；高亮块带 1.3 过冲且改写 width/height。',
      improvement: '统一临界阻尼弹簧驱动高亮 transform 位移，减少侧边栏重排属性并错峰淡入标签。',
      recommendedReason: '连点折叠与切项目零撕裂，高亮胶囊丝滑跟手且去除了机械回弹。',
      perfCost: '低（Layout 次数降 70%+）', devDifficulty: '高', archChange: true, vdConflict: '部分冲突（VD-040 保留轻微过冲）',
      paramsSchema: [
        { key: 'response', label: '弹簧 Response (s)', type: 'range', min: 0.12, max: 0.45, step: 0.02 },
        { key: 'dampingRatio', label: '阻尼比 Damping Ratio', type: 'range', min: 0.6, max: 1.2, step: 0.05 },
        { key: 'duration', label: '当前 CSS 时长 (ms)', type: 'range', min: 100, max: 400, step: 10 },
      ],
      variants: {
        A: { label: '当前：220ms 布局过渡 + 1.3 过冲高亮', duration: 220, response: 0.28, dampingRatio: 0.72, mode: 'css-overshoot' },
        B: { label: '推荐：临界阻尼弹簧 (1.0 / 0.22s) 无过冲', duration: 220, response: 0.22, dampingRatio: 1.0, mode: 'spring-critical' },
        C: { label: '极致：速度继承弹簧 + 标签微位错峰 + 内容协同', duration: 220, response: 0.24, dampingRatio: 0.96, mode: 'spring-ultimate' },
      },
    },
    {
      id: 'FL-005', priority: 'P0', category: 'interactive', scenarioId: 'sc-04',
      name: '升级 LayerDrawer 与 LayerModal 为物理弹簧状态机 + 关闭即时透传',
      component: 'Layers.tsx / ExperimentDrawer / SettingsDialog',
      currentProblem: '抽屉中途打断实测出现 191→0→192px 瞬移与 -1298→+2587px/s 速度断崖；关闭期间遮罩阻塞点击底层台账；弹窗带 1.32 过冲。',
      improvement: '用连续物理弹簧驱动 progress 与 velocity，任意时刻反转保留当前位置与速度；关闭第 1 帧释放 pointer-events。',
      recommendedReason: '彻底根治打断跳变与等待感，是最能瞬间感受到“Apple 丝滑感”的核心改造。',
      perfCost: '极低（纯 transform/opacity 合成）', devDifficulty: '中', archChange: true, vdConflict: '冲突（VD-007 固定 300/220ms Tween）',
      paramsSchema: [
        { key: 'response', label: '打开 Response (s)', type: 'range', min: 0.14, max: 0.50, step: 0.02 },
        { key: 'closeResponse', label: '关闭 Response (s)', type: 'range', min: 0.12, max: 0.40, step: 0.02 },
        { key: 'dampingRatio', label: '阻尼比 Damping Ratio', type: 'range', min: 0.65, max: 1.2, step: 0.05 },
        { key: 'offsetPct', label: '入场位移 (%)', type: 'range', min: 10, max: 100, step: 5 },
        { key: 'scale', label: '初始缩放 Scale', type: 'range', min: 0.92, max: 1.0, step: 0.005 },
        { key: 'bgDepth', label: '背景景深微缩 (C)', type: 'range', min: 0, max: 0.03, step: 0.005 },
      ],
      variants: {
        A: { label: '当前：GSAP 固定 300/220ms（打断硬切+阻塞）', mode: 'fixed-jump', durationOpen: 300, durationClose: 220, response: 0.30, closeResponse: 0.22, dampingRatio: 1.0, offsetPct: 40, scale: 0.985, bgDepth: 0 },
        B: { label: '推荐：临界阻尼弹簧 (1.0 / 0.28s) + 关闭即透传', mode: 'spring', response: 0.28, closeResponse: 0.22, dampingRatio: 1.0, offsetPct: 32, scale: 0.99, bgDepth: 0 },
        C: { label: '极致：速度继承弹簧 + 背景轻柔景深推进 + 实时追踪', mode: 'spring-depth', response: 0.26, closeResponse: 0.20, dampingRatio: 0.95, offsetPct: 28, scale: 0.985, bgDepth: 0.015 },
      },
    },
    {
      id: 'FL-006', priority: 'P0', category: 'combined', scenarioId: 'sc-06',
      name: '消除 ScopePage key={project.id} 整树重挂，建立持久化框架与悬停预取',
      component: 'ScopePage / ExperimentsPanel / ResourcesPanel',
      currentProblem: '切项目强制卸载重挂整张 Table，连切 8 项目产生 186ms LoAF 与 +29.5MB 堆内存飙升，每次重复播整页 120ms 淡入。',
      improvement: '移除 key={project.id} 保持页面框架与表头常驻，仅更新数据体并加入侧边栏 120ms 悬停预加载。',
      recommendedReason: '切项目耗时降低 65%+，实现 Finder 般的稳重瞬切体验。',
      perfCost: '极低（大幅减少 GC 与挂载耗时）', devDifficulty: '中', archChange: true, vdConflict: '部分冲突（VD-030 整页淡入 120ms）',
      paramsSchema: [
        { key: 'fadeMs', label: '数据区交叉淡化 (ms)', type: 'range', min: 0, max: 220, step: 10 },
        { key: 'prefetchMs', label: '悬停预取延迟 (ms)', type: 'range', min: 0, max: 300, step: 20 },
      ],
      variants: {
        A: { label: '当前：整树销毁重挂 + 120ms 全页重播淡入', mode: 'remount', fadeMs: 120, prefetchMs: 0 },
        B: { label: '推荐：持久化框架 + 90ms 数据轻淡 + 120ms 预取', mode: 'persistent', fadeMs: 90, prefetchMs: 120 },
        C: { label: '极致：持久化框架 + 预取瞬切 + 共享标题空间锚定', mode: 'shared-element', fadeMs: 80, prefetchMs: 100 },
      },
    },
    {
      id: 'FL-007', priority: 'P0', category: 'interactive', scenarioId: 'sc-12',
      name: '移出 background-attachment: fixed 并评估纯 CSS Liquid Glass 替代 glisse SVG 滤镜',
      component: 'AppShell / glass.css / index.css',
      currentProblem: 'glisse 注入 20KB Base64 PNG 与 SVG feDisplacementMap 并在调宽时反复重算；background-attachment: fixed 拖慢滚动合成。',
      improvement: '背景迁移至独立 position: fixed 层；工具栏提供纯 CSS 1px 高光 + 12px 饱和模糊光学层，并提供低性能/减少透明降级。',
      recommendedReason: '显著降低办公本核显 GPU 与主线程合成成本，光学质感更纯净无锯齿。',
      perfCost: '低（消除 SVG 离屏位移与背景重绘）', devDifficulty: '低~中', archChange: true, vdConflict: '冲突（UI.md 当前指定 glisse）',
      paramsSchema: [
        { key: 'blur', label: '模糊半径 Blur (px)', type: 'range', min: 0, max: 24, step: 1 },
        { key: 'saturate', label: '饱和度 Saturate (%)', type: 'range', min: 100, max: 200, step: 5 },
        { key: 'tintAlpha', label: '静止底色不透明度', type: 'range', min: 0.25, max: 0.92, step: 0.03 },
        { key: 'scrolledAlpha', label: '滚动后不透明度', type: 'range', min: 0.5, max: 0.95, step: 0.03 },
        { key: 'highlightAlpha', label: '1px 边缘高光强度', type: 'range', min: 0, max: 1, step: 0.05 },
      ],
      variants: {
        A: { label: '当前：5px 模糊 + SVG 折射滤镜 + fixed 背景', blur: 5, saturate: 125, tintAlpha: 0.37, scrolledAlpha: 0.79, highlightAlpha: 0.44, svgRefract: true },
        B: { label: '推荐：纯 CSS 12px 模糊 + 160% 饱和 + 精细 1px 高光', blur: 12, saturate: 160, tintAlpha: 0.54, scrolledAlpha: 0.84, highlightAlpha: 0.65, svgRefract: false },
        C: { label: '极致：多层自适应光学厚度 + 滚动柔影 + 顶部镜面反光', blur: 16, saturate: 175, tintAlpha: 0.50, scrolledAlpha: 0.86, highlightAlpha: 0.82, svgRefract: false, specular: true },
      },
    },
    {
      id: 'FL-008', priority: 'P1', category: 'arch-only', scenarioId: 'sc-11',
      name: '修复登录页 BrandScene Canvas 每帧重分配 GPU 缓冲区',
      component: 'BrandScene.tsx / LoginPage.tsx',
      currentProblem: '2.8 秒入场动画内每帧赋值 canvas.width/height 导致 GPU 缓冲区每帧销毁重分配，造成启动/登录交接 250ms 卡顿。',
      improvement: '仅在 ResizeObserver 尺寸变化时重设 canvas 尺寸；缓存静态背景渐变层；登录淡出时立即取消 rAF。',
      recommendedReason: '低成本高收益的纯底层修复，让首次启动与登录过渡顺滑稳定。',
      perfCost: '极低（绘制开销降 70%+）', devDifficulty: '低', archChange: false, vdConflict: '无冲突',
      paramsSchema: [
        { key: 'reallocPerFrame', label: '每帧重设画布尺寸 (A 缺陷复现)', type: 'select', options: ['on', 'off'] },
        { key: 'duration', label: '星环入场时长 (ms)', type: 'range', min: 800, max: 3200, step: 100 },
      ],
      variants: {
        A: { label: '当前：每帧重分配 GPU 缓冲区 (2800ms)', reallocPerFrame: 'on', duration: 2800 },
        B: { label: '推荐：按需尺寸 + 离屏底图缓存 (2200ms)', reallocPerFrame: 'off', duration: 2200 },
      },
    },
    {
      id: 'FL-009', priority: 'P1', category: 'interactive', scenarioId: 'sc-01',
      name: '建立全站分级 pointerdown 即时微交互体系',
      component: 'glass.css / motion.css / theme.ts / 所有控件',
      currentProblem: '部分按钮带 1.32 过冲弹跳，而大量图标按钮、表格行、日历格、Checkbox、Switch 在按下瞬间缺少细腻统一反馈。',
      improvement: '按控件层级区分缩放与阻尼：标准按钮 0.978、图标 0.94、行项纯背景压深不缩放、Switch 按下微拉伸、Checkbox 路径绘制。',
      recommendedReason: '全站指尖反馈即时、克制、层次分明，无“所有控件同一种弹跳”的廉价感。',
      perfCost: '极低（纯合成与色值过渡）', devDifficulty: '低~中', archChange: false, vdConflict: '部分冲突（UI.md 原按钮参数）',
      paramsSchema: [
        { key: 'btnScale', label: '标准按钮按下 Scale', type: 'range', min: 0.92, max: 1.0, step: 0.004 },
        { key: 'iconScale', label: '图标按钮按下 Scale', type: 'range', min: 0.88, max: 1.0, step: 0.01 },
        { key: 'pressMs', label: '按下响应时长 (ms)', type: 'range', min: 30, max: 140, step: 5 },
        { key: 'releaseMs', label: '松手回弹时长 (ms)', type: 'range', min: 80, max: 300, step: 10 },
        { key: 'overshoot', label: '松手过冲 (Bezier Y2)', type: 'range', min: 1.0, max: 1.4, step: 0.02 },
      ],
      variants: {
        A: { label: '当前：80ms/220ms 1.32 过冲，图标/开关反馈不一', btnScale: 0.975, iconScale: 0.956, pressMs: 80, releaseMs: 220, overshoot: 1.32 },
        B: { label: '推荐：分级临界阻尼（按下 60ms / 松手 150ms 无过冲）', btnScale: 0.978, iconScale: 0.94, pressMs: 60, releaseMs: 150, overshoot: 1.0 },
        C: { label: '极致：真弹簧回位 + Switch 按压微拉伸 + Checkbox 绘勾', btnScale: 0.976, iconScale: 0.93, pressMs: 50, releaseMs: 165, overshoot: 1.0, springMicro: true },
      },
    },
    {
      id: 'FL-010', priority: 'P1', category: 'interactive', scenarioId: 'sc-02',
      name: '项目拖拽排序升级为 Pointer Events 1:1 实体直操与弹簧让位',
      component: 'CatalogSidebar.tsx',
      currentProblem: 'HTML5 原生 draggable 只有半透明静态残影和 2px 插入线，拖动时相邻项不让位，松手后才补播 150ms FLIP。',
      improvement: 'Pointer Events + setPointerCapture 6px 迟滞后 1:1 保留抓取偏移跟随，邻项实时弹簧让位，松手携带速度自然落槽。',
      recommendedReason: '实现 Apple Direct Manipulation，兼具精准防误触与极佳实体手感。',
      perfCost: '极低（仅 transform 可见列表项）', devDifficulty: '中~高', archChange: false, vdConflict: '部分冲突（VD-056 仅 2px 插入线）',
      paramsSchema: [
        { key: 'liftScale', label: '拾起缩放 Scale', type: 'range', min: 1.0, max: 1.06, step: 0.005 },
        { key: 'response', label: '邻项让位 Response (s)', type: 'range', min: 0.1, max: 0.35, step: 0.02 },
        { key: 'dampingRatio', label: '落槽阻尼比', type: 'range', min: 0.75, max: 1.1, step: 0.05 },
      ],
      variants: {
        A: { label: '当前：半透明原位 + 2px 线 + 松手后跳移', mode: 'native-line', liftScale: 1.0, response: 0.15, dampingRatio: 1.0 },
        B: { label: '推荐：1:1 实体跟手 + 临界阻尼实时让位 (0.18s)', mode: 'pointer-spring', liftScale: 1.015, response: 0.18, dampingRatio: 1.0 },
        C: { label: '极致：1:1 拾起浮影 + 速度交接落槽 + 边缘自动滚动', mode: 'pointer-momentum', liftScale: 1.022, response: 0.18, dampingRatio: 0.88 },
      },
    },
    {
      id: 'FL-011', priority: 'P1', category: 'interactive', scenarioId: 'sc-04',
      name: '统一 Segmented / 抽屉 Tab / 搜索 / 设置的连续弹簧滑块',
      component: 'ScopePage / ExperimentDrawer / SearchPage / SettingsDialog',
      currentProblem: 'Segmented 与抽屉 Tab 带 1.32 弹跳且不可速度连续打断；搜索过滤与设置左侧栏完全没有滑块动画直接硬切。',
      improvement: '封装统一临界阻尼弹簧指示器（damping 1.0, response 0.20s），连续快速切换丝滑转向；内容区配合 ±8px 方向轻淡。',
      recommendedReason: '消除同类控件体验割裂，快速连点多个 Tab 如水银般跟手。',
      perfCost: '极低', devDifficulty: '低~中', archChange: false, vdConflict: '部分冲突（VD-007 Tab 原地淡入）',
      paramsSchema: [
        { key: 'response', label: '滑块 Response (s)', type: 'range', min: 0.10, max: 0.36, step: 0.02 },
        { key: 'dampingRatio', label: '滑块阻尼比', type: 'range', min: 0.65, max: 1.15, step: 0.05 },
        { key: 'contentShift', label: '内容方向位移 (px)', type: 'range', min: 0, max: 20, step: 2 },
      ],
      variants: {
        A: { label: '当前：220ms 1.32 过冲（部分控件无滑块）', mode: 'css-overshoot', response: 0.22, dampingRatio: 0.72, contentShift: 0 },
        B: { label: '推荐：统一临界阻尼弹簧 (1.0 / 0.20s) + 8px 方向淡入', mode: 'spring', response: 0.20, dampingRatio: 1.0, contentShift: 8 },
        C: { label: '极致：速度继承弹簧 + 胶囊弹性拉伸 + 12px 空间滑移', mode: 'spring-stretch', response: 0.22, dampingRatio: 0.92, contentShift: 12 },
      },
    },
    {
      id: 'FL-012', priority: 'P1', category: 'perf-exp', scenarioId: 'sc-07',
      name: '表格大数据量滚动专项优化（rAF 柔影 + 惰性菜单 + 虚拟滚动实验）',
      component: 'TableOverflow / ExperimentsPanel / ResourcesPanel / tables.css',
      currentProblem: 'scroll 未节流同步读取几何；每行预挂 Dropdown 实例；大列表（200~10,000 行）全量渲染 DOM 易卡顿。',
      improvement: '保留 100% 原生滚动，scroll 改 passive + rAF 动态浮现表头/固定列柔影，行菜单惰性挂载，大数据集启用虚拟滚动。',
      recommendedReason: '兼顾 Windows 触控板原生手感与万级数据稳定 60/120fps 滚动。',
      perfCost: '极低（万行场景 DOM 节点降 98%）', devDifficulty: '中', archChange: false, vdConflict: '无冲突（严守 VD-131）',
      paramsSchema: [
        { key: 'virtualize', label: '虚拟滚动窗口化', type: 'select', options: ['off', 'auto', 'always'] },
        { key: 'edgeShadow', label: '滚动动态表头/列阴影', type: 'select', options: ['off', 'on'] },
      ],
      variants: {
        A: { label: '当前：全量渲染 DOM + 静态分隔线', virtualize: 'off', edgeShadow: 'off' },
        B: { label: '推荐：CSS contain + 惰性菜单 + 动态柔影 + 大数据虚拟化', virtualize: 'auto', edgeShadow: 'on' },
        C: { label: '极致：全程虚拟窗口化 + 零抖动固定列动态景深柔影', virtualize: 'always', edgeShadow: 'on' },
      },
    },
    {
      id: 'FL-013', priority: 'P1', category: 'interactive', scenarioId: 'sc-05',
      name: '弹出菜单/右键菜单象限锚定 + 底部多选栏/最近搜索平滑进出',
      component: 'ContextMenu / ResourcesPanel (.selection-bar) / ProjectSearchBar (.search-recent)',
      currentProblem: '右键菜单未按屏幕四象限设 transform-origin；底部多选玻璃栏和最近搜索浮层完全无动画凭空闪现。',
      improvement: '按弹出象限动态设锚点；多选栏从底部弹簧上浮、最近搜索从输入框底边锚定展开。',
      recommendedReason: '消除全站所有突兀闪现的浮层，建立清晰的空间来源因果。',
      perfCost: '极低', devDifficulty: '低~中', archChange: false, vdConflict: '无冲突',
      paramsSchema: [
        { key: 'durationIn', label: '菜单入场时长 (ms)', type: 'range', min: 60, max: 240, step: 10 },
        { key: 'durationOut', label: '菜单退场时长 (ms)', type: 'range', min: 40, max: 180, step: 10 },
        { key: 'scale', label: '初始缩放 Scale', type: 'range', min: 0.88, max: 1.0, step: 0.01 },
      ],
      variants: {
        A: { label: '当前：固定 top 锚点 120/80ms；多选栏与搜索建议无动画', durationIn: 120, durationOut: 80, scale: 0.96, quadrant: false, barAnim: false },
        B: { label: '推荐：动态四象限锚点 130/85ms + 多选栏/搜索平滑显现', durationIn: 130, durationOut: 85, scale: 0.94, quadrant: true, barAnim: true },
        C: { label: '极致：物理弹簧锚点展开 + 连续菜单无缝过渡 + 悬停磁吸高亮', durationIn: 150, durationOut: 80, scale: 0.92, quadrant: true, barAnim: true, springMenu: true },
      },
    },
    {
      id: 'FL-014', priority: 'P2', category: 'interactive', scenarioId: 'sc-05',
      name: 'Toast 通知队列支持物理弹簧重排与悬停暂停',
      component: 'ToastProvider / motion.css',
      currentProblem: '上方旧 Toast 消失后下方通知瞬间向上硬跳补位；鼠标悬停阅读时仍会突然消失。',
      improvement: '队列接入临界阻尼弹簧补位，新消息轻柔滑入，悬停暂停倒计时。',
      recommendedReason: '高频操作产生多条提示时沉稳有序、不跳动、不打断阅读。',
      perfCost: '极低', devDifficulty: '低', archChange: false, vdConflict: '无冲突（保持 VD-024/096）',
      paramsSchema: [
        { key: 'response', label: '补位弹簧 Response (s)', type: 'range', min: 0.14, max: 0.4, step: 0.02 },
        { key: 'hoverPause', label: '悬停暂停倒计时', type: 'select', options: ['off', 'on'] },
      ],
      variants: {
        A: { label: '当前：仅淡入淡出，移除时下方硬跳', response: 0.01, hoverPause: 'off', reflow: false },
        B: { label: '推荐：临界阻尼平滑补位 (0.22s) + 悬停暂停', response: 0.22, hoverPause: 'on', reflow: true },
        C: { label: '极致：玻璃质感卡片 + 弹簧堆叠景深 + 悬停展开', response: 0.24, hoverPause: 'on', reflow: true, glassToast: true },
      },
    },
    {
      id: 'FL-015', priority: 'P2', category: 'interactive', scenarioId: 'sc-06',
      name: '概览页日历翻月方向过渡与项目卡片临界阻尼微交互',
      component: 'OverviewPage / Calendar / index.css',
      currentProblem: '切换日期/月份/月年选择器直接硬替换；项目卡片悬停使用 1.32 过冲弹跳略显轻浮。',
      improvement: '项目卡片改为临界阻尼微抬与按下微压；翻月增加 ±10px 方向淡化，月年切换增加轻微深度缩放。',
      recommendedReason: '让首页概览具有 macOS 原生仪表的克制与空间节奏感。',
      perfCost: '极低', devDifficulty: '低', archChange: false, vdConflict: '部分冲突（VD-040 卡片保留轻微过冲）',
      paramsSchema: [
        { key: 'hoverLift', label: '卡片悬停上浮 (px)', type: 'range', min: 0, max: 6, step: 0.5 },
        { key: 'monthShift', label: '翻月方向位移 (px)', type: 'range', min: 0, max: 24, step: 2 },
      ],
      variants: {
        A: { label: '当前：卡片 1.32 弹跳 -2px；日历硬切无方向', hoverLift: 2, monthShift: 0, overshoot: true },
        B: { label: '推荐：临界阻尼微抬 -1.5px + 按下微压 + 10px 翻月方向', hoverLift: 1.5, monthShift: 10, overshoot: false },
        C: { label: '极致：弹簧卡片深度 + 日历选中蓝块连续滑动 + 月年缩放钻取', hoverLift: 2, monthShift: 14, overshoot: false, slidingDay: true },
      },
    },
    {
      id: 'FL-016', priority: 'P2', category: 'interactive', scenarioId: 'sc-11',
      name: '团队管理页成员设备展开与搜索框伸缩平滑化',
      component: 'TeamPage / team-setup.css',
      currentProblem: '设备列表用 hidden 硬切展开造成下方成员跳变；团队搜索框条件渲染突兀出现。',
      improvement: '展开列表采用平滑高度+错峰淡入；搜索图标→输入框采用 Safari 风格水平平滑延展。',
      recommendedReason: '与侧边栏项目折叠体验保持一致，消除生硬跳动。',
      perfCost: '极低', devDifficulty: '低', archChange: false, vdConflict: '无冲突',
      paramsSchema: [
        { key: 'duration', label: '展开/伸缩时长 (ms)', type: 'range', min: 100, max: 360, step: 10 },
      ],
      variants: {
        A: { label: '当前：hidden 直接硬切无过渡', duration: 0 },
        B: { label: '推荐：200ms 临界阻尼平滑展开与搜索栏伸缩', duration: 200 },
        C: { label: '极致：弹簧高度展开 + 设备项逐条轻量浮现', duration: 230, stagger: true },
      },
    },
    {
      id: 'FL-017', priority: 'P1', category: 'combined', scenarioId: 'sc-11',
      name: '慢速 SMB 共享盘感知流畅度增强（防闪烁状态机 + 搜索零防抖清空）',
      component: 'ExperimentsPanel / ResourcesPanel / ProjectSearchBar',
      currentProblem: 'Updating 提示无延迟易在 200ms 抖动下闪烁；搜索清空走 300ms 防抖；无缓存切目录瞬间白屏。',
      improvement: 'Updating 增加 250ms 延迟与 300ms 最短停留；清空搜索 0ms 立即返回；300ms 内保留旧列表轻柔降透明度。',
      recommendedReason: '在公司真实 SMB 网络波动下沉稳、不乱闪、且绝不做虚假乐观欺骗。',
      perfCost: '极低', devDifficulty: '低~中', archChange: false, vdConflict: '无冲突（强化 VD-062/071/119）',
      paramsSchema: [
        { key: 'updatingDelay', label: 'Updating 显现延迟 (ms)', type: 'range', min: 0, max: 500, step: 25 },
        { key: 'minShow', label: 'Updating 最短停留 (ms)', type: 'range', min: 0, max: 600, step: 50 },
        { key: 'clearDebounce', label: '搜索清空延迟 (ms)', type: 'range', min: 0, max: 300, step: 50 },
      ],
      variants: {
        A: { label: '当前：0ms 立即闪现 Updating；清空等 300ms', updatingDelay: 0, minShow: 0, clearDebounce: 300, keepOld: false },
        B: { label: '推荐：250ms 延迟 + 300ms 停留 + 0ms 清空 + 旧数据柔和占位', updatingDelay: 250, minShow: 300, clearDebounce: 0, keepOld: true },
      },
    },
    {
      id: 'FL-018', priority: 'P2', category: 'interactive', scenarioId: 'sc-09',
      name: '文件拖入区域动态玻璃成形与低成本模糊优化',
      component: 'ResourcesPanel / resources.css',
      currentProblem: '拖入文件瞬间硬切开启大面积 10px 模糊与边框，首帧易卡顿且视觉生硬。',
      improvement: '改为独立合成覆盖层 140ms 临界阻尼显现 + 提示胶囊微缩放；大面积投放区降至 6px 柔和模糊。',
      recommendedReason: '拖入反馈如 Finder 般优雅吸纳，同时降低核显首帧压力。',
      perfCost: '低', devDifficulty: '低', archChange: false, vdConflict: '无冲突（保留 VD-054/055）',
      paramsSchema: [
        { key: 'duration', label: '显现时长 (ms)', type: 'range', min: 0, max: 280, step: 10 },
        { key: 'blur', label: '投放区模糊 (px)', type: 'range', min: 0, max: 14, step: 1 },
      ],
      variants: {
        A: { label: '当前：0ms 硬切 + 10px 大面积模糊', duration: 0, blur: 10 },
        B: { label: '推荐：140ms 柔和显现 + 6px 低成本玻璃雾化', duration: 140, blur: 6 },
        C: { label: '极致：弹簧吸纳微缩 + 呼吸边框高光 + 胶囊跟随浮现', duration: 170, blur: 8, breathing: true },
      },
    },
    {
      id: 'FL-019', priority: 'P2', category: 'combined', scenarioId: 'sc-06',
      name: '列表↔详情 / 台账↔文件 / 搜索返回保留滚动位置（可选）',
      component: 'ScopePage.tsx',
      currentProblem: '每次切换 section 或搜索返回强制 scrollTop = 0，核对数据时频繁丢失阅读位置。',
      improvement: '会话级内存缓存 projectId + section 的滚动像素，在 useLayoutEffect 首帧前无闪烁恢复。',
      recommendedReason: '高频核对工作流大幅减少重复翻找疲劳，符合 macOS 空间记忆。',
      perfCost: '零开销', devDifficulty: '低', archChange: false, vdConflict: '直接冲突（VD-124 要求返回顶部）',
      paramsSchema: [
        { key: 'restoreScroll', label: '返回时恢复滚动位置', type: 'select', options: ['off', 'on'] },
      ],
      variants: {
        A: { label: '当前 (VD-124)：每次切换/返回强制滚回顶部', restoreScroll: 'off' },
        B: { label: '推荐：保留并无闪烁恢复原滚动位置与焦点行', restoreScroll: 'on' },
      },
    },
    {
      id: 'FL-020', priority: 'P3', category: 'combined', scenarioId: 'sc-06',
      name: '概览卡片→项目页 View Transitions 共享元素过渡 & 语言切换零抖动（可选）',
      component: 'OverviewPage / ProjectHeading / LanguageToggle',
      currentProblem: '点击项目卡片进入项目时与目标标题无空间关联；中英文切换偶发按钮宽度微抖。',
      improvement: '渐进增强共享图标块/标题滑移过渡（220ms 临界阻尼）；语言按钮锁定最小宽度实现零位移交叉淡化。',
      recommendedReason: '画龙点睛的空间连续性，不支持或 Reduced Motion 时自动静默降级。',
      perfCost: '极低（浏览器合成层原生执行）', devDifficulty: '中', archChange: false, vdConflict: '部分冲突（VD-030 仅 120ms 淡入）',
      paramsSchema: [
        { key: 'duration', label: '共享过渡时长 (ms)', type: 'range', min: 120, max: 400, step: 20 },
      ],
      variants: {
        A: { label: '当前：120ms 整页原地淡入，无卡片关联', duration: 120, shared: false },
        B: { label: '推荐：持久化壳层 + 90ms 轻柔过渡 + 语言零抖动', duration: 90, shared: false, lockLangWidth: true },
        C: { label: '极致：卡片图标与标题 220ms 共享元素空间滑移过渡', duration: 220, shared: true, lockLangWidth: true },
      },
    },
  ];

  /**
   * Realistic calibration demo data (deterministic, zero real business data)
   */
  Lab.DEMO_PROJECTS = [
    { id: 'prj-01', name: 'STLA-Medium 冬季标定', desc: '2026 黑河高寒能量管理与热泵标定项目', icon: 'snow', records: 48, files: 136, updated: '今天 14:20' },
    { id: 'prj-02', name: 'STLA-Large 800V 充放电', desc: '高倍率快充热边界与电池衰减验证台账', icon: 'bolt', records: 64, files: 218, updated: '今天 11:05' },
    { id: 'prj-03', name: 'EDM 减速器 NVH 专项', desc: '高频啸叫阶次分析与悬置优化原始采数', icon: 'wave', records: 32, files: 94, updated: '昨天 17:42' },
    { id: 'prj-04', name: 'PHEV 混动模式切换平顺性', desc: '发动机介入扭矩补偿与离合器标定记录', icon: 'gear', records: 51, files: 142, updated: '昨天 09:18' },
    { id: 'prj-05', name: 'OBD/OBM 欧七法规认证', desc: 'Euro 7 排放监控与诊断阈值认证数据包', icon: 'shield', records: 29, files: 88, updated: '12/15 16:30' },
    { id: 'prj-06', name: '热管理整车风洞环模试验', desc: '-30℃~+45℃ 全工况空调与电驱热平衡', icon: 'temp', records: 41, files: 120, updated: '12/14 15:12' },
  ];

  const MODELS = ['STLA-M AWD', 'STLA-M FWD', 'STLA-L 800V', 'STLA-S EV', 'PHEV-P2'];
  const EXECUTORS = ['张伟 (Wei Zhang)', '李敏 (Min Li)', '王磊 (Lei Wang)', '陈思 (Si Chen)', '刘洋 (Yang Liu)'];
  const BATTERIES = ['98kWh NMC811', '82kWh LFP', '118kWh 800V', '73kWh NMC622'];
  const VALIDITIES = ['valid', 'valid', 'valid', 'pending', 'invalid'];
  const TESTS = [
    'WLTC 低温冷启动能耗复测', '高寒坡道起步扭矩响应标定', '800V 10%-80% 超充温升监测',
    '急加速电驱啸叫 NVH 采集', '制动能量回收平顺性标定', '高速巡航热泵 COP 效率测试',
    'OBD 催化器诊断阈值验证', '低电量 SOC 跳变边界工况', '整车涉水绝缘阻值复核'
  ];

  Lab.generateRecords = function (count) {
    const rows = new Array(count);
    for (let i = 0; i < count; i++) {
      const day = String(1 + (i % 28)).padStart(2, '0');
      const month = String(1 + (Math.floor(i / 28) % 12)).padStart(2, '0');
      rows[i] = {
        id: 'rec-' + String(i + 1).padStart(5, '0'),
        vin: 'LVS' + String(100 + (i % 900)) + String(10000000 + i * 37).slice(0, 8),
        vehicleModel: MODELS[i % MODELS.length],
        name: TESTS[i % TESTS.length] + ' #' + (i + 1),
        testDate: `2026-${month}-${day}`,
        executor: EXECUTORS[i % EXECUTORS.length],
        battery: BATTERIES[i % BATTERIES.length],
        validity: VALIDITIES[i % VALIDITIES.length],
        files: 1 + (i % 6),
        comment: i % 3 === 0 ? '已完成原始 MF4 校核，环境温度 -18℃' : '常规采数批次，待最终评审确认',
      };
    }
    return rows;
  };

  Lab.DEMO_FOLDERS = [
    { id: 'f-root', parent: null, name: '全部文件夹', count: 14 },
    { id: 'f-winter', parent: 'f-root', name: '01_黑河高寒标定原始数据', count: 6 },
    { id: 'f-inca', parent: 'f-winter', name: 'INCA_MDF4_高速采集', count: 4 },
    { id: 'f-nvh', parent: 'f-root', name: '02_NVH_阶次分析报告', count: 4 },
    { id: 'f-cal', parent: 'f-root', name: '03_刷写包与标定说明', count: 4 },
  ];

  Lab.DEMO_FILES = [
    { id: 'file-1', folder: 'f-inca', name: '20261216_STLA-M_ColdStart_-25C_Run04_FullChannel.mf4', size: '184.6 MB', uploader: '张伟', time: '2026-12-16 14:22', pending: false },
    { id: 'file-2', folder: 'f-inca', name: '20261216_BMS_CellBalancing_SOC15_80_ThermalLog.dat', size: '42.8 MB', uploader: '李敏', time: '2026-12-16 13:50', pending: true },
    { id: 'file-3', folder: 'f-inca', name: 'STLA_M_VCU_v4.12.8_WinterRelease_CalibParams.hex', size: '6.4 MB', uploader: '王磊', time: '2026-12-15 18:10', pending: false },
    { id: 'file-4', folder: 'f-inca', name: 'HeatPump_COP_Map_Validation_Summary_RevC.xlsx', size: '3.1 MB', uploader: '陈思', time: '2026-12-15 11:05', pending: false },
    { id: 'file-5', folder: 'f-nvh', name: 'EDM_RearAxle_Order24_Whine_Waterfall_80kph.pdf', size: '12.9 MB', uploader: '刘洋', time: '2026-12-14 16:40', pending: false },
    { id: 'file-6', folder: 'f-cal', name: 'Flash_Procedure_STLA_Medium_OBD_Euro7_v2.docx', size: '1.8 MB', uploader: '张伟', time: '2026-12-13 09:30', pending: false },
  ];

  /**
   * Persistent Decision Store (auto-saves exact choice, notes, and full resolved parameters)
   */
  const STORAGE_KEY = 'stla-tdm.fluidity-lab.decisions.v1';

  Lab.DecisionStore = {
    data: {},
    customParams: {},

    load() {
      try {
        const raw = localStorage.getItem(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          this.data = parsed.decisions || {};
          this.customParams = parsed.customParams || {};
        }
      } catch {
        this.data = {};
        this.customParams = {};
      }
    },

    save() {
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({
          version: '1.0',
          updatedAt: new Date().toISOString(),
          decisions: this.data,
          customParams: this.customParams,
        }));
      } catch {}
    },

    get(flId) {
      return this.data[flId] || { choice: '', note: '', params: null, updatedAt: null };
    },

    setChoice(flId, choice, note) {
      const item = Lab.FL_ITEMS.find((x) => x.id === flId);
      const prev = this.get(flId);
      const resolvedParams = choice === 'custom'
        ? { ...(this.customParams[flId] || item?.variants?.B || {}) }
        : (item?.variants?.[choice] ? { ...item.variants[choice] } : null);
      this.data[flId] = {
        choice,
        note: note !== undefined ? note : prev.note,
        params: resolvedParams,
        planVersion: 'fluidity-lab-v1',
        updatedAt: new Date().toISOString(),
      };
      this.save();
    },

    setNote(flId, note) {
      const prev = this.get(flId);
      this.data[flId] = { ...prev, note, updatedAt: new Date().toISOString() };
      this.save();
    },

    getCustomParams(flId) {
      const item = Lab.FL_ITEMS.find((x) => x.id === flId);
      return { ...(item?.variants?.B || {}), ...(this.customParams[flId] || {}) };
    },

    setCustomParams(flId, params) {
      this.customParams[flId] = { ...params };
      if (this.get(flId).choice === 'custom') {
        this.data[flId].params = { ...params };
        this.data[flId].updatedAt = new Date().toISOString();
      }
      this.save();
    },

    getStats() {
      let decided = 0, discuss = 0, undecided = 0;
      for (const item of Lab.FL_ITEMS) {
        const c = this.get(item.id).choice;
        if (!c) undecided++;
        else if (c === 'discuss') discuss++;
        else decided++;
      }
      return { total: Lab.FL_ITEMS.length, decided, discuss, undecided };
    },

    exportJSON() {
      const out = {
        product: 'STLA-TDM',
        phase: 'Phase 2 Fluidity Experience Lab Decisions',
        exportedAt: new Date().toISOString(),
        summary: this.getStats(),
        items: Lab.FL_ITEMS.map((item) => {
          const d = this.get(item.id);
          return {
            id: item.id,
            name: item.name,
            priority: item.priority,
            category: item.category,
            vdConflict: item.vdConflict,
            choice: d.choice || 'undecided',
            note: d.note || '',
            params: d.params || (d.choice && item.variants[d.choice]) || null,
            planVersion: d.planVersion || 'fluidity-lab-v1',
            updatedAt: d.updatedAt || null,
          };
        }),
      };
      return JSON.stringify(out, null, 2);
    },

    exportMarkdown() {
      const stats = this.getStats();
      const lines = [
        '# STLA-TDM 流畅性升级最终决策记录',
        '',
        `- 导出时间：${new Date().toLocaleString('zh-CN')}`,
        `- 决策进度：已选 ${stats.decided} / 待讨论 ${stats.discuss} / 未选 ${stats.undecided}（共 ${stats.total} 项）`,
        '',
        '| 编号 | 优先级 | 改进名称 | 最终选择 | 是否改写原 VD | 精确动效/技术参数 | 个人备注 |',
        '|---|---|---|---|---|---|---|',
      ];
      const labels = { A: 'A 保留当前', B: 'B 推荐方案', C: 'C 极致方案', custom: '自定义方案', skip: '暂不修改', discuss: '待讨论', '': '未选择' };
      for (const item of Lab.FL_ITEMS) {
        const d = this.get(item.id);
        const paramStr = d.params ? '`' + JSON.stringify(d.params) + '`' : '-';
        lines.push(`| ${item.id} | ${item.priority} | ${item.name} | ${labels[d.choice || '']} | ${item.vdConflict} | ${paramStr} | ${(d.note || '-').replace(/\|/g, '\\|')} |`);
      }
      return lines.join('\n');
    },
  };

  Lab.DecisionStore.load();
})(window);
