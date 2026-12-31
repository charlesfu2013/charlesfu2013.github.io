# 2027 跨年倒计时 · charlesfu2013.github.io

> 新岁将至，万事可期。

一个为 2027 年元旦准备的个人跨年主页。

**在线访问：<https://charlesfu2013.github.io/>**

![2027 跨年倒计时预览](preview.png)

## 它能做什么

- **北京时间跨年倒计时**：对焦 `2027-01-01 00:00:00 +08:00`，每秒对齐刷新。午夜到达后自动切换为「你好，2027。」，开始记录 2027 已经走过的时间，并进入更密集的烟花庆祝状态，而不是停在负数。
- **粒子夜空 Sky Lab**：五种氛围可独立开关，偏好会记在当前浏览器里。
  - **极光**：Canvas 绘制的极光帘幕与 CSS 极光光晕。
  - **星树**：由数百个星尘粒子组成的旋转光树，带螺旋灯带和树顶星芒。
  - **初雪**：带轻微风摆、明暗闪烁与六角雪晶的飘雪粒子。
  - **流星雨**：随机划过的单颗流星，以及偶发的小型流星群。
  - **烟花**：自动绽放；点击夜空或按「点亮夜空」可手动放烟花。
- **写给 2027**：把一句话封存进时光胶囊，最多 120 字，按纯文本安全渲染；只保存在本机浏览器，可随时修改。
- **烟花声音**：默认静音，不会自动播放；点击「开启声音」后才播放。
- **贴心的适配**：从 320px 手机到 1920px 桌面均有布局；支持键盘操作、`Esc` 关闭氛围面板并还原焦点；尊重系统「减少动态效果」偏好。
- **零第三方 CDN**：字体使用系统字体回退，图标为内联 SVG，所有脚本、样式与音频都在本仓库内。

## 本地预览

```powershell
python -m http.server 8765
# 浏览器打开 http://127.0.0.1:8765/
```

直接双击 [index.html](index.html) 也能查看页面，但为了音频、本地存储与页内跳转的稳定表现，建议使用本地 HTTP 服务。

## 修改成自己的版本

- **日期**：在 [timer.js](timer.js) 顶部修改 `TARGET_MS` 与 `YEAR_START_MS`，并把 [index.html](index.html) 中的年份和相关文案一并替换。
- **主题**：颜色、字体栈和圆角等集中在 [style.css](style.css) 顶部的 CSS 变量里。
- **夜空**：五种氛围的绘制与偏好逻辑都在 [sky.js](sky.js)；`getTreeGeometry()` 控制星树在不同屏幕宽度下的位置和大小。
- **心愿**：文案与校验在 [wish.js](wish.js)；存储键分别是 `charlesfu-2027-wish-v1` 和 `charlesfu-2027-sky-v1`。

## 项目结构

| 文件 | 用途 |
| --- | --- |
| [index.html](index.html) | 页面结构与 SEO / Open Graph 元信息 |
| [style.css](style.css) | 午夜编辑风格的视觉、动效与响应式布局 |
| [timer.js](timer.js) | 北京时间倒计时、2026 年度进度与午夜状态切换（同时供 Node 单测使用） |
| [sky.js](sky.js) | Canvas 粒子夜空：极光、星树、初雪、流星雨、烟花与 Sky Lab 面板 |
| [wish.js](wish.js) | 本地心愿胶囊：校验、存取、编辑与安全渲染 |
| [ui.js](ui.js) | 滚动后的导航栏毛玻璃状态 |
| [404.html](404.html) | 自定义 404 页面 |
| [audio/fireworks.mp3](audio/fireworks.mp3) | 可选烟花环境音（来自原项目） |
| [tests/timer.test.cjs](tests/timer.test.cjs) | 倒计时核心逻辑的 Node 单元测试 |
| [tests/browser_check.py](tests/browser_check.py) | Selenium 浏览器端到端检查与响应式截图 |
| [preview.png](preview.png) | 页面预览图 |
| [og-cover.png](og-cover.png) | 1200×630 社交分享封面 |

## 测试

Node 单元测试（无需安装依赖）：

```powershell
node --test tests/timer.test.cjs
```

浏览器端到端检查（需先启动本地服务，另需 Chrome、Python 3 与 Selenium）：

```powershell
pip install -r requirements-dev.txt
python tests/browser_check.py
```

浏览器检查覆盖：桌面结构、资源自包含、午夜前后倒计时、午夜庆祝画面、Sky Lab 键盘与持久化、声音、心愿存取与编辑、9 个视口（320×568 至 1920×1080）的布局，以及减少动态效果偏好。

## 部署

仓库名 `charlesfu2013.github.io` 直接对应 GitHub Pages 用户主页。`main` 分支根目录就是网站产物，[.nojekyll](.nojekyll) 让 GitHub Pages 跳过 Jekyll 处理。推送后 GitHub Pages 会自动构建，无需单独的构建步骤。

## 隐私

- 没有后端、统计脚本、第三方字体或外部资源请求。
- 心愿和 Sky Lab 偏好只保存在当前浏览器的 `localStorage`，不会上传到任何地方。
- 清空浏览器站点数据会同时移除本地心愿与氛围偏好。

## 致谢与许可

- 原项目：[inter1oper/Happy-New-Year-Countdown](https://github.com/inter1oper/Happy-New-Year-Countdown)，MIT License，Copyright (c) 2021 Ryan Chen。
- 原始烟花灵感：[GabeStah 的 CodePen](https://codepen.io/GabeStah/pen/BZxJmy)。
- 2027 版由 Charles Fu 重新设计：保留原项目的许可与署名，新增极光、星树、初雪、流星雨、Sky Lab、2027 跨年逻辑与心愿胶囊。

完整许可见 [LICENSE](LICENSE)。
