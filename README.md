# 2027 跨年倒计时 · Celestial Atelier

> 新岁将至，万事可期。

一个为 2027 年元旦准备的个人跨年主页：**真实 3D 粒子夜空**、可变形的主雕塑、克制的午夜编辑式排版。

**在线访问：<https://charlesfu2013.github.io/>**

![2027 跨年倒计时预览](preview.png)

## 这一次为什么更“高级”

改版前做了几组参考调研，得到的共同点很一致：

- [Agence F+](https://www.awwwards.com/sites/agence-f) 的实时 WebGL 粒子场、[Event Horizon](https://github.com/theohoug/theohoug) 的 GPU 粒子叙事，都把**一个主视觉做到极致**，而不是叠加许多并列特效。
- [Noire](https://github.com/Rhea-Incc/project-noire-v2) 强调“不靠复杂堆叠制造高级感”：深色留白、粒子缓慢浮现，让观众先产生好奇。
- [Formwork Nebula](https://github.com/shellcat-com/formwork-nebula) 的银河、[Tresmares Capital](https://animorio.com/en/journal/tresmares-capital-how-its-made/) 的粒子云海，都依赖**景深、光晕、缓慢运动与指针交互**，而不是平面贴图。

所以这一版做了三件事：

1. **把 2D 夜空换成 WebGL / Three.js 真 3D 场景**：主雕塑是 GPU 粒子构成的三维「2027」，带 Z 轴厚度、透视、轨道星环、指针视差与 Bloom；不是把平面文字加一层模糊。
2. **做减法，聚焦一个主体**：桌面端改为左文案 / 右雕塑的不对称构图；只保留一颗主雕塑、一个面板、一套克制的墨黑 + 香槟金 + 冰蓝配色。
3. **把质感做进细节**：本地 Bodoni Moda 展示字体、液态玻璃倒计时、全局胶片颗粒、细线分隔、精准的间距和动效时长。

## 新版亮点

- **真 3D 粒子主雕塑**
  - 默认形态「2027」由 12,000 个粒子（手机 5,500）从本地 Bodoni Moda 字形采样、建立厚度后，从星云中汇聚成形。
  - 顶点着色器负责汇聚入场、呼吸、闪烁、景深明暗和指针视差，全部由 GPU 计算。
  - 在「氛围」面板点击「星树」，约 1.85 秒内平滑变形为 3D 星树：锥形树身、螺旋灯带、暖色灯球与树顶星芒；再点「2027」可变形回来。
  - 手机、平板和桌面共用同一套 3D 场景，按视口重新构图与缩放。
- **真实 3D 氛围层**
  - **极光**：三片自定义着色器曲面，随时间波动、流动，并带有垂直光幕纹理。
  - **初雪**：数千个 3D 雪粒，带有前后景深、横向摆动和闪烁。
  - **流星雨**：3D 空间中的流星轨迹，随机单颗出现，也会偶尔成群落划过。
  - **烟花**：带火箭尾迹的 3D 烟花，爆裂粒子按球壳分布；点击夜空或「点亮夜空」可手动放，午夜后自动更密集。
  - 「氛围」面板独立开关四层氛围，偏好保存在当前浏览器；主雕塑形态也会记住。
- **北京时间跨年倒计时**
  - 对焦 `2027-01-01 00:00:00 +08:00`，对齐秒边界更新，并显示 2026 年进度。
  - 午夜自动切换为「你好，2027。」并开始记录 2027 已走过的时间，不会停在负数；烟花同时进入庆祝模式。
- **写给 2027 的心愿胶囊**
  - 最多 120 字，按纯文本安全渲染，只保存在当前浏览器，可反复修改。
- **细节与可靠性**
  - 本地字体与 Three.js，无第三方 CDN、无外部请求、无统计脚本。
  - 减少动态效果偏好下暂停环境动画与自动烟花，但保留用户主动触发的烟花。
  - WebGL 不可用时自动降级到 CSS 版场景（倒计时和其余功能不受影响）。
  - 全站支持键盘操作、`Esc` 关闭面板并恢复焦点。
  - 自定义 404 页面、Open Graph 分享封面、favicon 与 sitemap。

## 本地预览

ES Module 需要正确的 JavaScript MIME 类型，Windows 上直接用 Python 的 `http.server` 常会把 `.js` 当作 `text/plain`，因此仓库自带一个零依赖的静态服务器：

```powershell
node serve.mjs
# 浏览器打开 http://127.0.0.1:8765/
```

也可以指定端口：`node serve.mjs 8080`。

## 测试

核心倒计时单元测试（无需安装依赖）：

```powershell
node --test tests/timer.test.cjs
```

浏览器端到端检查（先启动 `node serve.mjs`，并安装 Chrome 与 Selenium）：

```powershell
pip install -r requirements-dev.txt
python tests/browser_check.py
```

检查覆盖：桌面结构与自包含资源、WebGL 场景处于激活状态、倒计时与午夜状态切换、主雕塑 GPU 变形与键盘操作、面板焦点管理、偏好持久化（含主雕塑形态）、声音、心愿存取/修改/安全渲染、10 个视口（320×568 至 1920×1080）的布局与溢出，以及减少动态效果模式。

## 项目结构

| 路径 | 用途 |
| --- | --- |
| [index.html](index.html) | 页面结构、SEO / Open Graph、import map 与无障碍语义 |
| [style.css](style.css) | 视觉系统、字体、玻璃面板、响应式与减少动效规则 |
| [scene.js](scene.js) | WebGL 场景：3D 粒子雕塑（2027 / 星树）、极光、雪、流星、烟花、Bloom 后处理与场景面板 |
| [timer.js](timer.js) | 北京时间倒计时、年度进度、午夜状态切换（同时供 Node 单测使用） |
| [wish.js](wish.js) | 本地心愿胶囊：校验、存取、编辑与安全渲染 |
| [ui.js](ui.js) | 页面滚动后的导航栏毛玻璃状态 |
| [serve.mjs](serve.mjs) | 零依赖本地预览服务器（正确 MIME，带自定义 404） |
| [vendor/three/](vendor/three/) | 本地化 Three.js 0.180.0 与 EffectComposer / UnrealBloomPass 等 addons |
| [assets/fonts/](assets/fonts/) | 本地 Bodoni Moda 500 / 600 字体子集（SIL OFL） |
| [audio/fireworks.mp3](audio/fireworks.mp3) | 可选烟花环境音（来自原项目） |
| [tests/timer.test.cjs](tests/timer.test.cjs) | 倒计时逻辑的 Node 单元测试 |
| [tests/browser_check.py](tests/browser_check.py) | Selenium 端到端检查与响应式截图 |
| [404.html](404.html) | 自定义 404 页面 |
| [preview.png](preview.png) / [og-cover.png](og-cover.png) | 预览图与 1200×630 分享封面 |

## 自定义指南

- **修改年份**：在 [timer.js](timer.js) 顶部改 `TARGET_MS` 与 `YEAR_START_MS`，并搜索替换 [index.html](index.html) 中的 `2027` / `2026` 文案。
- **修改 3D 粒子雕塑**：
  - 字形采样与「2027」粒子在 `scene.js` 的 `buildSculpture()`；
  - 星树形状在 `buildTreePoints()`（高度、半径、灯球配色）；
  - 渐变色在 `textPalette` / `treePoints` 中调整；
  - 粒子数量在 `initScene()` 的 `buildSculpture(compact ? 5500 : 12000)`。
- **调整氛围**：极光在 `buildAurora()` 与 `AURORA_*` 着色器；雪、流星、烟花分别对应 `buildSnow`、`sparkMeteor`、`createRocket` / `spawnBurst`。
- **调整性能**：`resizeRenderer()` 中把像素比上限设为桌面 1.75 / 手机 1.5；低端设备可进一步减少粒子数量或 `UnrealBloomPass` 强度。
- **配色与字体**：颜色变量在 [style.css](style.css) 顶部 `:root`；字体文件在 `assets/fonts/`。
- **存储键**：`charlesfu-2027-sky-v2`（雕塑形态与氛围层）、`charlesfu-2027-wish-v1`（心愿）。

## 部署

仓库 `charlesfu2013.github.io` 直接对应 GitHub Pages 用户主页：`main` 分支根目录即产物，无需构建步骤；[.nojekyll](.nojekyll) 让 Pages 跳过 Jekyll。Three.js 与字体文件已随仓库提交，因此部署过程不依赖 npm 安装或外部 CDN。推送到 `main` 后 GitHub Pages 会自动构建。

## 隐私

- 没有后端、统计脚本、第三方字体或外部运行时请求（Three.js、字体、音频都在本仓库内）。
- 心愿与场景偏好只保存在当前浏览器的 `localStorage`，不会上传。
- 清空浏览器站点数据会同时移除本地心愿与场景偏好。

## 设计参考

- [Agence F+ — Awwwards](https://www.awwwards.com/sites/agence-f)
- [Event Horizon / theohoug — GPU particle journey](https://github.com/theohoug/theohoug)
- [Formwork Nebula — 95k-particle galaxy](https://github.com/shellcat-com/formwork-nebula)
- [Noire Genesis Phase One — slow emergence](https://github.com/Rhea-Incc/project-noire-v2)
- [Tresmares Capital — how it's made](https://animorio.com/en/journal/tresmares-capital-how-its-made/)

## 致谢与许可

- 原项目：[inter1oper/Happy-New-Year-Countdown](https://github.com/inter1oper/Happy-New-Year-Countdown)，MIT License，Copyright (c) 2021 Ryan Chen。
- 原始烟花灵感：[GabeStah 的 CodePen](https://codepen.io/GabeStah/pen/BZxJmy)。
- 3D 渲染：[Three.js](https://threejs.org/) 0.180.0，MIT License；许可文件见 [vendor/three/LICENSE](vendor/three/LICENSE)。
- 展示字体：[Bodoni Moda](https://fonts.google.com/specimen/Bodoni+Moda)（Fontsource 6.0.1 的 Latin 子集），SIL Open Font License 1.1；许可文件见 [assets/fonts/OFL.txt](assets/fonts/OFL.txt)。
- 2027 场景与排版由 Charles Fu 重新设计；原项目署名与 MIT 许可完整保留。完整许可见 [LICENSE](LICENSE)。
