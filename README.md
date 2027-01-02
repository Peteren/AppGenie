<div align="center">

# 🧞 AppGenie · App 许愿池

**过去，你只能在电脑前向 AI 许愿开发小工具；**  
**现在，部署一次 AppGenie，随时随地在手机上向 AI 大人许愿，几分钟后手机与电脑双端直接开玩！**

**简体中文** · [English](./README.en.md) · [日本語](./README.ja.md)

[![Version](https://img.shields.io/badge/version-v1.2.0-6366F1?style=flat-square)](https://github.com/Peteren/AppGenie)
[![License: MIT](https://img.shields.io/badge/license-MIT-2E8B57?style=flat-square)](./LICENSE)
[![Python](https://img.shields.io/badge/Python-3.11%2B-3776AB?style=flat-square)](https://www.python.org/)
[![React](https://img.shields.io/badge/React-19%20%2B%20Vite-61DAFB?style=flat-square)](https://react.dev/)

<br />

![MyAppMG Hero Banner](./docs/images/hero-banner.jpg)

</div>

> **💬 一点坦白说明**
> - **关于代码**：这个工具本身也是我直接向 AI 许愿、一步步边玩边测「聊」出来的！测出 Bug 我会自己测并让 AI 修，但**代码我其实没有看过**。如果你对这个项目感兴趣、或者想把它改造成更适合自己的形态，欢迎直接部署后交给你的 AI 一起讨论魔改！
> - **顺便一提**：连这次建仓库、写这份 README 以及提交到 GitHub，也全都是 AI 帮我干的 😂
> - **关于多语言**：当前版本界面仅支持**简体中文**——因为我这周的 AI 额度用完啦 😅 等下周额度恢复后，下次更新会第一时间加入多语言界面（English / 日本語 / 简体中文）。

---

## ✨ 为什么做 AppGenie？

日常用 AI 写小工具或小游戏时，总有几个痛点：
- **只能在电脑前折腾**：出门在外突然想要个记账本、番茄钟、聚餐 AA 计算器或 2048 小游戏，只能等回家打开电脑再写。
- **写完很难在手机上用**：每个小工具端口不同、没有统一入口、手机排版错乱、还得自己配局域网或 HTTPS。
- **越积越多不好管**：几十个散落的小脚本各自启停，想改个功能又要翻半天目录。

**AppGenie（App 许愿池）** 把「个人微应用平台 + 手机端仿 iOS 小组件桌面 + AI App 许愿池」合而为一：
1. 在电脑上部署并常驻后台（支持 Windows 独立桌面客户端 + 系统托盘静默运行）。
2. 手机扫码进入你的专属工具箱（支持添加到手机主屏幕当独立 App 使用）。
3. **随时在手机上打开「App 许愿池」写下一句话**（比如「做一个解压电子木鱼」或「做一个触屏 2048 小游戏」），家里的电脑自动唤醒 Antigravity AI 开发、规范校验、分配端口并热部署上线——**手机上直接点开就用，电脑端同样无缝可用！**

---

## 🚀 核心功能一览

| 模块 | 亮点功能 |
| --- | --- |
| **✨ App 许愿池** | • 手机 / 电脑随时一句话许愿，支持**附带参考图/手绘草图**生成<br>• 内置 **100 个快捷灵感池**（70 款生活效率小工具 + 30 款休闲小游戏），每次随机推荐 5 个，一键换一批<br>• 自动化流水线：**AI 开发 → 静态/规范 8 项校验 → 失败自动自愈 → 分配端口热部署**<br>• 全生命周期管理：**增量迭代修改**、**多版本快照双向回滚**、**AI 一键修 Bug**、快速改名换色、ZIP 导入导出与单应用数据备份/重置<br>• 等待生成时附带二次元恶搞玩梗「⚡ 点击为AI大人加速」解压小按钮（完成后自动防误触保护） |
| **📱 手机 4×7 多屏桌面** | • 像真手机一样支持**自由增删桌面屏（最多 8 屏）**、长按图标实时让位拖拽、跨屏移动与文件夹整理<br>• **声明式桌面小组件框架**：支持 `1×2 / 1×4 / 2×2 / 2×4` 四种规格，自由排版与左上角锚定缩放<br>• 深度移动端防误缩放、离线秒开、暖纸亮色 / 深邃暗色双主题 + 自定义壁纸与毛玻璃视觉 |
| **🖥️ 电脑端统一管理** | • 固定左侧栏 + 独立桌面窗口（pywebview）+ 系统托盘常驻 + Windows 开机自启<br>• 统一启停 / 重启所有托管微应用、实时查看运行日志、一键打开项目/数据目录<br>• 支持将任意符合 `toolbox.json` 规范的第三方项目目录或 ZIP 包一键安装进工具箱 |
| **🌐 单端口反代 & 远程穿透** | • **单端口统一入口（`:9000`）**：无论安装或许愿生成了多少个小工具，手机只需访问一个地址即可全自动反向代理，无需折腾多端口防火墙<br>• **自动识别 Tailscale 固定 HTTPS 域名（推荐）**：一次配置永久固定地址，私密 VPN 仅自己设备可访问，免 DNS 等待且原生支持手机摄像头 HTTPS 扫码<br>• 同时保留一键 **Cloudflare Quick Tunnel 公网 HTTPS 穿透** 作为备选，并支持公网隧道可选 **PIN 码门禁**（局域网/本机/Tailscale 免密） |

---

## 🔄 工作原理与生成流程

![MyAppMG AI 许愿池生成流程](./docs/images/workflow-diagram.jpg)

1. **① 手机随时许愿**：打开工具箱底部「许愿池」，选一个快捷灵感或写下你的想法（可选上传手绘草图/截图、选图标颜色），点击 **「开始许愿」**。
2. **② 电脑 AI 自动开发**：家里电脑端后端自动创建独立沙盒目录与端口，唤醒本地 Antigravity CLI（`agy`）编写完整 FastAPI 后端与纯离线移动端前端 UI，并自动声明桌面小组件接口。
3. **③ 自动校验与热部署**：自动执行语法与 8 项插件规范校验（如不通过自动触发一次 AI 自愈修复），通过后自动注册插件、启动服务并推送上线通知。
4. **④ 手机电脑双端即点即用**：应用广场立刻出现新图标，点开就能直接用；还可以把它的桌面小组件拖到手机首屏，后续随时「迭代修改」或「回滚历史版本」。

---

## 🎨 开箱即用的 4 个示例小程序

本仓库 `examples/` 目录内置了 4 个完全由 **App 许愿池 AI 一键生成** 的纯净示例小程序（首次启动会自动加载，不含任何个人隐私数据，且均自带桌面小组件）：

![内置示例小程序演示](./docs/images/examples-showcase.jpg)

| 示例小程序 | 目录 | 功能亮点 | 默认端口 |
| --- | --- | --- | --- |
| **📒 随手记账** | [`examples/sample-ledger`](./examples/sample-ledger) | 极简手机随手记账：快速录入金额、分类（餐饮/交通/购物/娱乐/其他）与备注，实时统计本月总支出与分类占比，支持桌面小组件 | `:8805` |
| **🍅 番茄钟** | [`examples/sample-pomodoro`](./examples/sample-pomodoro) | 25 分钟专注 / 5 分钟短休倒计时、离线 Web Audio 完成提示音、今日完成番茄统计与 7 天趋势图，支持桌面小组件快捷打卡 | `:8806` |
| **🪵 电子木鱼** | [`examples/sample-muyu`](./examples/sample-muyu) | 解压赛博电子木鱼：点击发出清脆离线木鱼音效并飘出「功德 +1」，支持自定义悬浮文案、自动敲击开关与总功德榜 | `:8807` |
| **💎 QQ秀模拟器** | [`examples/qqshow-simulator`](./examples/qqshow-simulator) · [独立仓库](https://github.com/Peteren/QQShow-Simulator) | 复刻经典 QQ秀 纸娃娃换装系统：1,300+ 像素/复古素材、红钻 LV8 免费试穿、相册合影、QQ2004–2015 经典名片与 70 个图标点亮，许愿池 v21 迭代成果 | `:8808` |

### ⭐ 许愿池重磅案例：QQ秀模拟器（连续迭代至 v21）

<table>
  <tr>
    <td align="center"><img src="./docs/images/screenshots/qqshow/wardrobe.jpg" width="180" alt="QQ秀衣柜" /><br /><sub><b>衣柜与收藏</b></sub></td>
    <td align="center"><img src="./docs/images/screenshots/qqshow/mall.jpg" width="180" alt="QQ秀商城" /><br /><sub><b>1300+ 复古商城</b></sub></td>
    <td align="center"><img src="./docs/images/screenshots/qqshow/card-classic.jpg" width="180" alt="QQ2004经典名片" /><br /><sub><b>经典资料卡</b></sub></td>
    <td align="center"><img src="./docs/images/screenshots/qqshow/versions.jpg" width="180" alt="v21版本历史" /><br /><sub><b>v1–v21 快照记录</b></sub></td>
  </tr>
</table>

> 想把 **QQ秀模拟器** 当作独立网页程序运行？请访问独立仓库：**[Peteren/QQShow-Simulator](https://github.com/Peteren/QQShow-Simulator)**。

---

## 📸 实机运行截图

### 手机端实拍（4×7 小组件桌面 · 随时许愿 · 许愿生成的电子木鱼）

<table>
  <tr>
    <td align="center"><img src="./docs/images/screenshots/mobile-home.png" width="260" alt="手机应用广场" /><br /><sub><b>手机端应用广场 & 桌面小组件</b></sub></td>
    <td align="center"><img src="./docs/images/screenshots/mobile-wish.png" width="260" alt="手机许愿池" /><br /><sub><b>手机端 App 许愿池</b></sub></td>
    <td align="center"><img src="./docs/images/screenshots/mobile-muyu.png" width="260" alt="手机电子木鱼" /><br /><sub><b>AI 许愿生成的电子木鱼实机界面</b></sub></td>
  </tr>
</table>

### 电脑端实拍（独立桌面窗口 · 许愿池管理 · 三款示例程序同屏）

| 电脑端应用广场 | 电脑端 App 许愿池 |
| :---: | :---: |
| ![电脑端应用广场](./docs/images/screenshots/pc-apps.png) | ![电脑端 App 许愿池](./docs/images/screenshots/pc-wish.png) |

<p align="center">
  <img src="./docs/images/screenshots/pc-sample.png" alt="电脑端三款示例小程序实拍" />
  <br />
  <sub><b>电脑端直接以独立窗口运行 3 个 AI 许愿示例小程序（电子木鱼 · 番茄钟 · 随手记账）</b></sub>
</p>

---

## 🛠️ 如何部署

### 环境要求

- **Python 3.11+**
- **Node.js 18+**（首次构建前端静态资源用）
- **Antigravity CLI（`agy`）**（可选：仅使用「AI 许愿池」自动开发新小程序时需要；不安装也能正常管理、运行和体验全部已有小工具）
- **cloudflared**（可选：仅需要出门在外通过公网 HTTPS 访问家里工具箱时需要，放入 `tools/cloudflared.exe` 或加入系统 `PATH` 即可）

### 方式一：源码一键启动（推荐，支持 Windows / macOS / Linux）

```bash
# 1. 克隆仓库
git clone https://github.com/Peteren/AppGenie.git
cd AppGenie

# 2. 创建并激活 Python 虚拟环境，安装后端依赖
python -m venv .venv
# Windows (PowerShell):
.\.venv\Scripts\Activate.ps1
# macOS / Linux:
# source .venv/bin/activate
pip install -r requirements.txt

# 3. 构建前端静态资源
cd frontend
npm install
npm run build
cd ..

# 4. 启动工具箱服务（默认监听 0.0.0.0:9000）
python -m uvicorn backend.main:app --host 0.0.0.0 --port 9000
```

启动完成后：
- **电脑端**：浏览器访问 `http://127.0.0.1:9000`（首次启动会自动加载 3 个示例小程序：随手记账、番茄钟、电子木鱼）。
- **手机端（同一 Wi-Fi 局域网）**：在电脑端进入「设置 → 手机连接与隧道」，用手机扫码即可直接打开；在 iOS Safari / Android 浏览器点击「添加到主屏幕」，即可像原生 App 一样全屏使用！

### 方式二：打包 Windows 独立桌面客户端（带系统托盘）

如果你使用 Windows，可以直接打包成无黑框的独立桌面 App（内嵌 WebView2 窗口 + 右下角系统托盘常驻）：

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File .\build_exe.ps1
```

打包完成后直接双击 `release\MyAppMG\MyAppMG.exe` 即可运行（支持在「设置 → 系统与数据安全」中开启 Windows 开机静默自启动）。

### 方式三：使用 Tailscale 获得固定 HTTPS 远程访问（强烈推荐 ⭐）

相比每次重启都会变化域名、还可能遇到 DNS 传播延迟的免费 Cloudflare 临时隧道，**Tailscale** 可以给你一个**永久固定、仅自己设备可访问的私密 HTTPS 域名**：

1. **安装并登录**：在家里电脑（或虚拟机）和手机上分别安装 [Tailscale](https://tailscale.com/download)，使用**同一个账号**登录。
2. **开启 Tailscale Serve 反向代理**（在电脑终端执行一次即可，重启后永久生效）：
   ```bash
   tailscale serve --bg 9000
   ```
   执行后会输出你的专属固定 HTTPS 地址，例如 `https://<你的设备名>.<你的tailnet>.ts.net/`。
   *(若提示尚未开启 HTTPS 证书，按终端给出的链接在 Tailscale 管理后台点击启用 HTTPS Certificates 后重跑一次即可。)*
3. **手机端访问**：打开手机 Tailscale 开关（显示 VPN 已连接），用 Safari / Chrome 打开上面的 `https://...ts.net/` 即可秒开，也可「添加到主屏幕」作为独立 App 使用！
4. **AppGenie 自动识别**：后端会自动检测本地 `tailscale serve` 状态（优先级：**Tailscale HTTPS > Cloudflare 临时隧道 > 局域网 HTTP**），在「设置 → 手机连接」中直接展示并生成二维码。

> **🔐 安全性说明**
> - Tailscale 相当于你的**私人加密 VPN**：别人即使知道这个域名，只要没登录你的 Tailscale 账号就完全无法访问。
> - 因此 **公网穿透 PIN 码仅在 Cloudflare 公网隧道下生效**，走局域网、本机或 Tailscale 私网访问时均自动免密。

---

## 📂 项目结构

```text
AppGenie/
├── backend/                    # FastAPI 后端：反向代理、进程托管、许愿池调度、隧道与 PIN 门禁
│   ├── main.py                 # 核心路由（/tb-api/*、/go/{id}、/tb-api/plugin-api/*）
│   ├── wish_pool.py            # AI 许愿池流水线、快照回滚与自动校验修复引擎
│   ├── registry.py             # 插件注册表与默认示例自动发现
│   ├── process_manager.py      # 托管子进程生命周期、日志采集与健康探针缓存
│   ├── proxy.py                # 零冲突反向代理引擎
│   ├── tunnel.py               # Cloudflare Quick Tunnel 管理
│   └── validator.py            # 新工具 8 项规范可用性校验器
├── frontend/                   # React 19 + Vite + TailwindCSS v4 前端
│   └── src/
│       ├── App.jsx             # 桌面固定侧栏 + 手机全屏多端壳层
│       ├── components/         # 4×7 跨屏桌面、小组件框架、许愿池、帮助与技术文档
│       └── data/wishIdeas.js   # 100 个内置快捷灵感题库（工具 + 小游戏）
├── examples/                   # 3 个纯净示例小程序（随手记账 / 番茄钟 / 电子木鱼）
├── docs/                       # 开发者接入规范、移动端 UI 规范与演示图集
│   ├── PLUGIN_DEV_AND_API_GUIDE.md
│   ├── MOBILE_UI_SPEC.md
│   └── images/
├── desktop_app.py              # Windows 独立桌面客户端（pywebview + pystray）
├── build_exe.ps1               # 一键打包脚本
└── requirements.txt
```

---

## 📚 进阶开发文档

想把自己现有的 Python / Node / Web 项目接入 AppGenie，或开发带桌面小组件的微应用？欢迎查阅：
- 📖 [插件接入与 API 开发规范（v2.0）](./docs/PLUGIN_DEV_AND_API_GUIDE.md)
- 📱 [移动端 UI 与小组件视觉设计规范（v2.0）](./docs/MOBILE_UI_SPEC.md)

---

## 🏷️ 版本记录

### v1.2.0（当前版本）
- **许愿池深度升级**：新增**思考深度（`low/medium/high/xhigh/max`）与 AI 模型选择器**，修复自带档位后缀模型与 `--effort` 冲突导致的调用失败，高档位超时提升至 `1500s`；支持**完整无截断日志**弹窗与 `.log` 下载、应用商店式**本版更新日志**、**实时额度监控**（周额度 / 5h 额度）、**多参考图上传（最多 6 张）**、**跨应用 `@引用` 联动**、**可选桌面小组件开关**（支持上线后补生成/重做/移除）及 **智能渐变图标生成器**（`backend/wish_icons.py`）。
- **许愿 / 迭代双 Tab 与插件管理联动**：许愿池拆分为 **`许愿`** 与 **`迭代`** 两个清晰标签页；**插件管理**卡片对许愿池来源应用（`category === 'wish'`）补齐全部许愿池操作按钮，原记录被删时可自动补链恢复；每次迭代自动更新 PC 应用广场卡片简介。
- **中断恢复与重试**：虚拟机/宿主机意外重启导致任务中断后，保留全部应用操作按钮，新增 **「确认并恢复可用」** 与在原应用上 **「重试上次任务」**；任务执行中新增并发防误操作保护。
- **个人使用习惯（全局设置二级菜单）**：支持基于过往许愿与迭代指令**一键分析提炼**（AI 提炼 + 本地规则兜底）、手动编辑与 **「自动应用到新许愿与迭代」** 开关，减少反复叮嘱。
- **手机桌面与图标体验升级**：编辑桌面（整理）浮层新增 **`42–72px` 全局图标大小滑杆**；更新后的应用名旁显示 iOS 风格**蓝点提醒**（打开一次自动消隐）；修复图标 1 小时强缓存问题（`ETag` / `no-cache` + `icon_ver`），在设置与桌面侧栏新增 **「强制刷新」** 按钮；修复「改名/图标」只改名却覆盖原专属图标的问题（默认保留原图，重绘前自动备份 `.png.bak`）。
- **底层可靠性与安全加固**：`settings.json` / `plugins.json` / `wishes.json` 全部升级为原子写入（`.tmp` + `os.replace`）；ZIP 导入与整机备份恢复加固路径穿越防护；版本回滚同步刷新注册表元数据。

### v1.1.0
- **新增内置示例「QQ秀模拟器」**：[`examples/qqshow-simulator`](./examples/qqshow-simulator)（同步发布独立仓库 [Peteren/QQShow-Simulator](https://github.com/Peteren/QQShow-Simulator)），开箱即玩并展示许愿池 v21 连续迭代能力。
- **接入 Tailscale 固定 HTTPS 自动识别**：后端新增 `get_tailscale_serve_url()`（15s 缓存），连接优先级自动调整为 `Tailscale HTTPS > Cloudflare Quick Tunnel > 局域网 HTTP`。
- **隧道与桌面端体验优化**：优化 `cloudflared` 探测与 Cloudflare DoH 连通性检测、记住自定义局域网 IP 与 PIN 设置、默认改为按需手动开启穿透；修复独立子窗口返回工具箱的残留关闭问题及全插件 `embed=1` 反代路由。

### v1.0.0
- 首次开源发布：完整包含「AI App 许愿池」「手机 4×7 跨屏小组件桌面」「单端口反代 + 公网 HTTPS 隧道与 PIN 门禁」「Windows 独立桌面客户端」与 3 个开箱即用的纯净示例小程序（随手记账 / 番茄钟 / 电子木鱼）。

---

## 📄 开源协议

本项目基于 [MIT License](./LICENSE) 开源，欢迎自由自托管、二次开发与分享你许愿出来的有趣小工具！
