---
version: alpha
name: STLA-TDM
description: "以 Stellantis 品牌为底色的标定试验台账和车型资源库。"
colors:
  primary: "#3860C7"
  primary-hover: "#2F52AD"
  primary-pressed: "#26438F"
  background: "#0A1334"
  link: "#B4C8FF"
  selected: "rgba(255,255,255,0.14)"
  text: "#F2F5FC"
  text-secondary: "#B9C3DC"
  surface: "rgba(255,255,255,0.07)"
  surface-subtle: "rgba(255,255,255,0.07)"
  surface-overlay: "rgba(15,25,68,0.88)"
  divider: "rgba(255,255,255,0.14)"
  control-border: "rgba(255,255,255,0.45)"
  focus: "#A9C1FF"
  success: "#7FDCAA"
  warning: "#F0C36B"
  danger: "#FF9EA6"
typography:
  ui:
    fontFamily: "Encode Sans, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, sans-serif"
  page-title:
    fontSize: "1.75rem"
    lineHeight: "2.25rem"
    fontWeight: 600
  panel-title:
    fontSize: "1.25rem"
    lineHeight: "1.75rem"
    fontWeight: 600
  section-title:
    fontSize: "1rem"
    lineHeight: "1.5rem"
    fontWeight: 600
  body:
    fontSize: "0.875rem"
    lineHeight: "1.25rem"
    fontWeight: 400
  meta:
    fontSize: "0.75rem"
    lineHeight: "1.125rem"
    fontWeight: 400
rounded:
  control: "0.25rem"
  overlay: "0.5rem"
spacing:
  xxs: "0.25rem"
  xs: "0.5rem"
  sm: "0.75rem"
  md: "1rem"
  lg: "1.5rem"
  xl: "2rem"
  app-bar-height: "4rem"
  navigation-width: "14.5rem"
  control-height: "2.25rem"
  table-header-height: "2.5rem"
  table-row-min-height: "2.75rem"
  detail-width: "30rem"
components:
  primary-button:
    backgroundColor: "{colors.primary}"
    textColor: "#FFFFFF"
    rounded: "{rounded.control}"
  primary-button-hover:
    backgroundColor: "{colors.primary-hover}"
    textColor: "#FFFFFF"
  primary-button-pressed:
    backgroundColor: "{colors.primary-pressed}"
    textColor: "#FFFFFF"
  selected-category:
    backgroundColor: "{colors.selected}"
    textColor: "{colors.link}"
  detail-drawer:
    backgroundColor: "{colors.surface-overlay}"
    textColor: "{colors.text}"
    rounded: "{rounded.overlay}"
  table-header:
    backgroundColor: "{colors.surface-subtle}"
    textColor: "{colors.text}"
  data-table:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
  table-divider:
    backgroundColor: "{colors.divider}"
  search-field:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.text}"
    rounded: "{rounded.control}"
  control-outline:
    backgroundColor: "{colors.control-border}"
  focus-ring:
    backgroundColor: "{colors.focus}"
  status-pending:
    textColor: "{colors.text-secondary}"
  status-valid:
    textColor: "{colors.success}"
  status-warning:
    textColor: "{colors.warning}"
  status-invalid:
    textColor: "{colors.danger}"
---

# STLA-TDM 前端视觉规范

## Overview

约 50 位标定工程师在 Windows 浏览器中登记试验、查询台账和补传原件。界面采用企业工具的密度，首屏从所选分类直接进入台账。**车型选择、分类树和表格构成一条连续的查找路径**。打开试验后沿用这条路径，按原目录层级浏览附件。[产品需求](docs/PRD.md) · [交互约定](UX-CONTRACT.md)

品牌采用 Stellantis 官网的 **Encode Sans 和深蓝色系**，整体为深蓝底色与磨砂玻璃质感：`#0A1334` 深蓝背景，半透明白色界面层，`#F2F5FC` 正文色，`#B9C3DC` 次要文字色，`#3860C7` 主操作蓝和 `#B4C8FF` 链接蓝。各状态颜色和尺寸是 STLA-TDM 的工作区取值。图示使用合成记录。[Stellantis 官网](https://www.stellantis.com/en) · [官网页面样式](https://www.stellantis.com/etc.clientlibs/stellantis-corporate/clientlibs/clientlib-site-page.min.acb18945266d6d08c0f3ee5e660d057e.css)

![STLA-TDM 冬试台账，左侧为车型和分类树，右侧为筛选、试验记录表格和登记操作](docs/assets/experiment-workbench.png)

### Logo

应用栏左侧使用 [Stellantis 字标](docs/assets/stellantis-wordmark.png)，因应用栏为深色，实际使用由原图生成的 [白色透明底版本](docs/assets/stellantis-wordmark-light.png)，原图保持不变。字标右侧以细分隔线隔开应用名 `STLA-TDM`。登录与注册沿用同一字标。登录与注册页使用整幅深蓝抽象背景：一枚半透明玻璃球体，环绕其上的星点环，斜向的细光带，以及底部缓缓展开的流动光线，沿用 Stellantis 字标中的星点语言。表单放在居中的磨砂玻璃卡片中，卡片透出并模糊背景。卡片内依次为字标、居中的短标题「登录」或「注册」、带图标的账号与密码输入框、主按钮，以及底部切换链接「还没有账号？注册」或「已有账号？登录」。输入框只保留底线，标签在聚焦或有内容时上浮并保持可见。背景不分左右区域。动效在页面打开时入场一次，约 2.6 秒，停在静态画面，点击背景空白处可再播放一次，界面不放播放按钮。系统开启减弱动态效果时直接显示静态画面。字标桌面参考宽度 144 px，窄屏可缩到 120 px，按比例缩放，保留完整文字与星点，四周至少留 12 px。文档保留原图，界面按字标内容范围等比取景。字标、应用名和标题各出现一次，侧栏留给车型与分类。字标作为图像时提供 `Stellantis` 的文本替代。[官方字标示例](https://www.stellantis.com/en/news/press-releases/2020/november/a-logo-to-express-the-spirit-of-stellantis)

### 主题落地

本文件的 YAML 记录视觉取值。静态原型将常用间距、控件高度、表格密度、抽屉宽度和动效集中在 `prototype/styles.css` 的 `:root`。台账与详情共用有效性样式，抽屉和确认框共用品牌色派生的阴影与遮罩。前端初始化时，在 `web/src/app/` 建立一份运行时主题，映射至 Ant Design `ConfigProvider` 与应用样式。品牌默认、悬停及按压状态映射到 `colorPrimary`、`colorPrimaryHover`、`colorPrimaryActive`。文字、底色和边界映射到 `colorText`、`colorTextSecondary`、`colorBgContainer`、`colorBorder`。状态映射到 `colorSuccess`、`colorWarning`、`colorError`。排版和控件高度映射到 `fontFamily`、`fontSize`、`controlHeight`、`borderRadius`，表格密度、选中和焦点样式由同一主题供共享组件使用。开发者改取值时同步核对文档和主题，页面使用语义取值。

## Colors

- 页面底层是与登录页同一幅深蓝抽象背景，静态呈现，不播放动效。应用栏、侧栏、台账、抽屉和确认框都是半透明的磨砂玻璃层，透出并模糊背景。`surface-subtle` 用于表头和侧栏，`divider` 用于分隔，`control-border` 用于需要辨识的输入边界。抽屉和确认框使用较不透明的 `surface-overlay`，保证文字清晰。
- `primary` 蓝用于主操作按钮，`link` 浅蓝用于记录链接、上级路径悬停、当前位置和强调文字。当前分类用半透明白色背景和 2 px 左边线。焦点用 2 px `focus` 且留间距。正常文字对比度至少 4.5:1，控件辨识边界和焦点至少 3:1。
- 有效性显示带文字的小状态点。待判定用次要文字色，有效用 `success`，无效用 `danger`。警告色用于等待同步等需注意的状态。有效性、共享盘连接和文件状态分别显示各自含义。
- 首版采用深色玻璃主题，浏览器控件按深色方案渲染。高对比模式下使用系统焦点与滚动条颜色，保证文本状态仍能辨识。

## Typography

拉丁字母、VIN、日期和数字使用 **Encode Sans**，中文回退到微软雅黑 UI／微软雅黑。将 Encode Sans 正常字宽的 WOFF2 及许可证随 Windows 发布包分发，由本机服务加载。页面使用固定字阶与行高，尊重浏览器缩放。标题、表头和操作用 600，正文用 400，固定格式的日期与数字优先采用等宽数字特性。VIN 和文件名保留原字符，可查看完整内容。[Encode Sans 字体及许可证](https://github.com/google/fonts/tree/main/ofl/encodesans)

## Layout

- 桌面以 64 px 应用栏和 232 px 分类区固定结构边界。工作区桌面左右留 32 px，窄屏留 16 px。常用间距为 4、8、12、16、24、32 px，信息间距随层级增加。
- 页面从上到下排列上级路径、当前分类标题和操作、筛选、结果数、台账、分页。标题、筛选首项、表格和页脚左边线对齐。车型资源库沿用相同结构，筛选针对文件名。
- 常用控件高 36 px，表头高 40 px，表格行最小高 44 px，按内容扩展。文件名、日期及 VIN 各自使用稳定的列对齐。详情打开时保留列表位置，桌面抽屉参考宽度 480 px。
- Windows 电脑优先保留左侧分类和台账全列，应用栏左端的按钮可隐藏侧栏，使台账占满主区宽度。1024 至 1199 CSS px 使用 192 px 侧栏与 24 px 主区边距。视口小于 1024 CSS px 时，车型与分类收进可展开导航，详情用独立视图。筛选和操作可换行。表格的横向滚动限定在自身区域，页面纵向自然滚动。页头、加载和错误反馈保留布局。

## Elevation & Depth

深色背景上用半透明白色层和背景模糊划分区域，不使用实色底。细分隔线和 1 px 亮边组织列表、侧栏和表单区块。浮层依靠亮边、统一阴影和可辨别的遮罩定位，列表与表单采用平面排列。应用样式统一设置滚动条，轨道透明，滑块采用 `control-border`，悬停和按压使用次要与正文文字色。

## Shapes

控件使用 4 px 圆角，浮层使用 8 px 圆角。表格和侧栏保持平直，边框为 1 px。圆点用于状态、文件传输等有实际含义的标记。

## Components

同一操作沿用同一按钮、标签、位置和反馈。一个页面区域保留一个主按钮，次要按钮用描边或文本。表格维持可扫读的平面。记录名称用浅蓝与 600 字重标示链接，悬停或键盘聚焦时增加下划线。表单标签总是可见，错误贴近字段。按钮的悬停、焦点、按压、禁用和等待状态要可区分，等待时尺寸稳定。图标沿用 Ant Design 线性图标，常用 16 px，图标按钮有可访问名称，语义含糊时补文字或提示。

### Motion

| 场景 | 动作 |
| --- | --- |
| 悬停、按压 | CSS 约 120 ms，保持原位。键盘焦点即时显示。 |
| 打开桌面详情 | 约 200 ms，`power2.out`，面板从右侧 12 px 移到原位，遮罩同步淡入。关闭约 150 ms。 |
| 共享盘、待同步与上传进度 | 文本跟随实际状态及时更新。进度根据真实传输推进，等待校验或发布时切换到相应文字。 |

GSAP Core 用于需要协调和中断的详情过渡，入口由共享抽屉提供。只动 `x` 与透明度，避免重排表格。快速开合时取消上一次补间，从当前状态继续。按面板作用域调用 `gsap.matchMedia()`，卸载时用该实例的 `revert()` 清理。`prefers-reduced-motion` 生效时直接切换内容，焦点和操作即时可用。抽屉由同一套过渡驱动，Ant Design 管理键盘、遮罩与焦点。[GSAP 媒体条件与清理](https://gsap.com/docs/v3/GSAP/gsap.matchMedia()/)

## Do's and Don'ts

- 台账用分类层级、区块位置和对齐说明关系。文字为定位、操作、状态和纠错服务。参见[前端开发规范](docs/ARCHITECTURE.md#前端开发规范)。
- 标题用当前分类或试验名，按钮用「登记试验」「上传文件」「重试失败项」等动词。重要状态信息留在相关对象旁。
- 品牌表达集中于字标、蓝色和字阶。数据区采用统一中性色、简洁表格和实际数据。
