# 桌面日历

适用于 Windows 11 x64 的离线公历月历。窗口采用 360 × 360 逻辑像素，周一开头。应用通过 Tauri 2 装载本地 React 界面。

## 运行

双击 Windows x64 安装程序，按向导即可安装。缺少 Microsoft Edge WebView2 Evergreen Runtime 时，默认安装包会联网补装。安装完成后，日历和三套皮肤均可离线使用。下文另有生成内置 WebView2 的离线安装包的方法。

- 按住标题区域可拖动窗口。左上菜单打开日期设置或退出应用，右上角星形按钮切换皮肤。
- 点本月日期可以选中。填色标示系统今天，描边标示选中日期。按「今天」回到本月并选中今天。
- 左拖看下一月，右拖看上一月。横向移动达到 8 逻辑像素启动预览，年月、插画和日期贴在同一块纸面上。鼠标牵引纸面，周围粒子通过弹簧耦合起伏，松手时达到内容区宽度 30% 提交一次。停住时揭示位置固定，局部形变在短暂消振后稳定。短拖及 Esc 取消会回弹。
- 可用 Tab 聚焦上一月或下一月按钮，再用 Enter 或空格触发。按钮触发整页缓动，约 620 毫秒完成。动画收尾前忽略重复翻页输入。系统减少动态效果时使用直线揭示并立即收尾。

每次打开都从系统当月开始。Windows 会在 `%APPDATA%\com.paperpond.desktopcalendar\settings.json` 保存外观和正常退出时的窗口位置。位置按物理屏幕坐标保存，加载时按当前显示器工作区和缩放恢复。配置无效时使用可用默认值。

## 日期显示和奶家人皮肤

- 左上菜单内有农历、节日以及周末和中国大陆班休三个独立开关，默认打开，退出后记住选择。
- 农历和传统节日可离线计算。同日同时有节名和农历时，格内优先显示节名，悬停可看完整日期。日期的「休」表示普通周末或公告安排的假期，「班」表示公告安排的调休上班。官方安排优先。
- 内置 2024–2027 年班休。在设置内可刷新当前浏览年份的官方公告，成功解析后存入本地缓存。刷新失败沿用原数据，未收录的年份仍标普通周末，调休班次以公告为准。
- 奶家人是第三套内置皮肤。每月轮换角色，选中工作日显示静态丧气，选中休息日显示静态大笑，班休公告优先。快速连点横幅角色三次才会播放约 2.7 秒的大笑动画，结束后恢复所选日期的表情。系统开启减少动态效果时保留表情切换。插画来源、生成说明和月序见 [奶家人素材说明](../public/skins/milk-family/ARTWORK.md)。

班休来源为国务院办公厅通知及政府网转载。[2024 年](https://app.www.gov.cn/govdata/gov/202310/25/508678/article.html) · [2025 年](https://www.forestry.gov.cn/c/www/szxx/594663.jhtml) · [2026 年](https://www.beijing.gov.cn/cs/gncs/zcwj/202603/t20260327_4568275.html) · [2027 年](https://www.dxh.gov.cn/ZWGK/zc_zwgk/ZFWJ/TZGG/202611/t20261106_2875104.shtml)。
## 从源码运行与打包

构建需要 Windows 上的 Node.js 24、Rust MSVC x64 工具链、Visual Studio C++ Build Tools 及 Windows SDK。安装程序使用 Tauri 的 NSIS 构建流程，首次构建需要网络下载 npm、Cargo 和打包依赖。

```powershell
npm ci
npm test
npm run tauri -- dev
npm run tauri -- build --bundles nsis --target x86_64-pc-windows-msvc
```

已经构建应用后，可重新打包同一 EXE，生成内置完整 WebView2 的离线安装程序。打包电脑需联网获取微软运行时。将离线安装程序另存为不同文件名，即可同时保留两种安装版。

```powershell
npm run tauri -- bundle --bundles nsis --target x86_64-pc-windows-msvc --config src-tauri/tauri.offline.conf.json
```

构建后，便携 EXE 位于 `src-tauri/target/x86_64-pc-windows-msvc/release`，安装程序位于该目录的 `bundle/nsis` 子目录。用 `npm run build` 单独检查 TypeScript 与前端构建。

程序按系统本地时间计算日期。日历与手势规则分别在 `src/calendar.ts` 和 `src/turn.ts`，内置皮肤参数在 `src/skins.ts`，窗口及设置持久化在 `src-tauri/src/main.rs`。桃桃池塘和月屿夜潮使用项目自绘矢量插画。奶家人贴图和奶蛋应用图标的来源见 [素材说明](../public/skins/milk-family/ARTWORK.md)。应用复用 Windows 系统字体，未随包分发字体文件。

`src/cloth.ts` 将相邻月份绘制为同一条经纬网格的纹理。49 × 25 个粒子通过结构弹簧和斜向弹簧耦合，通过带阻尼的 Verlet 积分更新。独立实现的 WebGL 顶点和片段着色器按网格形变计算光泽和折影。WebGL 不可用时由 CSS 整页翻动接管。系统减少动态效果时使用直线揭示。

框架与安装资料：[Tauri Windows 环境依赖](https://v2.tauri.app/start/prerequisites/)、[Tauri Windows Installer](https://v2.tauri.app/distribute/windows-installer/)。
