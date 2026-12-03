# desktop-calendar-Naiwa
Naiwa calendar
# 奶娃桌面日历1.0版本
一款小巧的 Windows 奶娃月历。按住日历横向拖动，日期、插画和月份会一起跟着鼠标起伏，顺势翻到相邻月份。也可以点顶部箭头翻月，点「今天」回到当前日期。
## 下载和安装
**[打开 1.0 发布页](https://github.com/hellobiyue/desktop-calendar-Naiwa/releases/tag/v1.0.0)** · **[直接下载 Windows 安装包 v1.0.exe（约 4.4 MB）](https://github.com/hellobiyue/desktop-calendar-Naiwa/releases/download/v1.0.0/v1.0.exe)**

下载无需登录 GitHub。直链打不开时，可以打开发布页，在 **Assets** 下点 `v1.0.exe`。下载完成后双击安装包，按向导安装。已在 Windows 11 x64 上验证启动。
电脑已有 Microsoft Edge WebView2 时，下载完安装包即可离线安装。缺少时，安装程序会尝试联网补装。安装包尚未签名，Windows 可能显示安全提示。
## 界面截图
| 桃桃池塘 · 月历 | 月屿夜潮 · 拖拽翻页 |
| --- | --- |
| <img src="./screenshots/calendar.png" width="340" alt="桃桃池塘皮肤下的十月月历，显示国庆节和调休班次"> | <img src="./screenshots/page-turn.png" width="340" alt="拖动月屿夜潮皮肤时，相邻两个月随纸面起伏"> |
| 日期显示开关 | 奶家人 · 选中休息日 |
| --- | --- |
| <img src="./screenshots/date-settings.png" width="340" alt="左上角菜单中的农历、节日、周末和中国大陆班休开关"> | <img src="./screenshots/milk-family.png" width="340" alt="奶家人皮肤中，选中周六后奶蛋露出静态笑脸"> |
## 主要功能
- **跟手翻月**。按住日期区向左拖看下个月，向右拖看上个月。短拖松手会回弹。
- **农历、节日和班休**。左上角菜单提供三个独立显示开关。普通周末标「休」，遇到官方调休以公告为准。内置 2024–2027 年中国大陆班休安排。
- **三套皮肤**。点右上角星形按钮，在桃桃池塘、月屿夜潮和奶家人之间切换。
- **奶家人表情**。每月轮换一个角色。选中工作日显示静态丧气表情，选中休息日显示静态笑脸。快速连点角色三次，会播放一小段大笑动画。
- **本地使用**。日历和内置班休可离线查看，皮肤与显示设置保存在本机。手动点「更新班休」时会联网获取对应年份的公告。
奶家人皮肤和奶蛋图标为参考角色形象重新绘制的同人素材。 [角色来源 · 奶蛙官网](https://milkyfrog.com/pai)

## 参与贡献

欢迎提交 Bug 修复、日历规则改进和文档 PR。先 Fork 仓库，在自己的分支修改，再向本仓库的 `main` 发起 Pull Request。请写明改动内容和验证方式。涉及界面时，可以附上截图。

在 Windows 上开发需要 Node.js 24、Rust MSVC x64 工具链、Visual Studio C++ Build Tools、Windows SDK 和 WebView2。完整构建说明见 [开发文档](./docs/BUILD.md)。

```powershell
npm ci
npm test
npm run tauri -- dev
```
