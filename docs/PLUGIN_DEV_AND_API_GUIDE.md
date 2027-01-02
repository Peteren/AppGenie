# AppGenie（App 许愿池）插件开发、双端适配规范与 API 参考（v2.0）

本文档用于指导你（或 AI 助手）在独立项目中开发新的小工具，使成品能够**零改动、一次性通过 8 项可用性校验**，并同时在 **电脑端** 与 **手机端（含桌面小组件）** 获得与平台完全一致的原生体验。

---

## 一、标准项目目录结构

一个可直接导入 MyAppMG（支持本地目录扫描或 `.zip` 上传安装）的标准工具目录如下：

```text
MyNewTool/
├── toolbox.json                  # 【必填】标准插件清单（导入与校验唯一入口）
├── assets/
│   └── <plugin_id>.png           # 【推荐】512×512 圆角透明底图标（四周留 24px 透明边距）
├── .venv/Scripts/python.exe      # 独立运行环境（轻量工具也可复用 MyAppMG/.venv）
├── app.py 或 backend/            # Web 服务端（FastAPI/Uvicorn，支持 --host/--port）
├── static/ 或 frontend/dist/     # 前端静态产物（单文件离线优先，避免外网 CDN）
└── data/                         # 工具自有持久化数据目录（SQLite / JSON / 媒体文件）
```

---

## 二、`toolbox.json` 完整清单规范

```json
{
  "id": "mytool",
  "name": "我的新工具",
  "short_name": "新工具",
  "description": "一句话说明工具用途，将显示在应用广场与插件管理卡片中。",
  "version": "1.0.0",
  "icon": "sparkles",
  "accent_color": "#4F46E5",
  "category": "tool",
  "data_dir": "data",
  "enabled": true,
  "auto_start": false,
  "capabilities": ["mobile-web", "lan-access", "theme-sync"],
  "widget": {
    "title": "新工具快捷卡片",
    "endpoint": "/api/widget",
    "default_size": "2x2"
  },
  "server": {
    "command": ".venv\\Scripts\\python.exe",
    "args": ["-m", "uvicorn", "app:app", "--host", "{host}", "--port", "{port}"],
    "cwd": ".",
    "env": {},
    "port": 8810,
    "host": "0.0.0.0",
    "health_path": "/api/health",
    "desktop_path": "/",
    "mobile_path": "/",
    "extra_links": []
  }
}
```

### 字段要点说明
- `id`：**必填**，2~32 位小写字母、数字、`-` 或 `_`（如 `bookmg`、`habit-tracker`）。
- `short_name`：手机 4 列桌面图标下方显示的简称，建议 **2~4 个汉字**，防止截断。
- `server.command` / `cwd` / `data_dir`：支持相对路径（相对 `toolbox.json` 所在目录），导入时自动解析为绝对路径。
- `server.args`：支持 `{host}` 和 `{port}` 占位符，由工具箱启动时自动注入。
- `server.port`：建议区间 `8000~8990`（`9000` 为工具箱保留端口；`8000 / 8765 / 8766` 为既有三款工具默认端口；`8800+` 为许愿池自动分配区间）。
- `widget`：**可选（强烈推荐）**，声明后该工具会自动出现在手机桌面「+ 小组件」库中。

---

## 三、导入时的 8 项可用性校验规则

无论是「扫描本地目录」「上传 ZIP 包」还是「App 许愿池自动部署」，工具箱都会执行同一套 8 项校验（`backend/validator.py`）：

1. **项目目录存在性**：目标根目录真实存在。
2. **`toolbox.json` 合法性**：根目录存在 `toolbox.json` 且为合法 JSON 对象。
3. **必填字段与类型**：`id`、`name`、`server.command`、`server.port` 完整且类型正确。
4. **工具 ID 规范**：匹配 `^[a-z0-9][a-z0-9_-]{1,31}$`。
5. **工作目录 `cwd` 存在性**：`server.cwd` 指向的目录存在。
6. **启动程序可执行性**：`server.command` 指向真实文件或系统 PATH 可找到的可执行程序。
7. **端口合法与零冲突**：范围 `1024~65535`，不等于 `9000`，且不与已安装的其他工具端口冲突。
8. **健康探测路径与数据目录**：`health_path` 以 `/` 开头（推荐 `/api/health`），提示 `data_dir` 就绪状态。

---

## 四、追加新工具时必须遵循的双端规则

### A. 服务端与单端口反代必须遵守的规则
1. **必须监听 `0.0.0.0` 并支持动态端口**：不得写死 `127.0.0.1` 或固定端口；通过 `--host {host} --port {port}` 或环境变量接收。
2. **必须提供 `GET /api/health`**：返回 HTTP 200 与 JSON（如 `{"status": "ok"}`），工具箱靠此接口判断服务是否真正启动就绪。
3. **首页 HTML 禁用强缓存**：`GET /` 返回 `HTMLResponse` 时务必加上 `Cache-Control: no-cache`，防止手机浏览器缓存旧版页面。
4. **所有接口与静态资源优先使用相对路径或根路径 `/api/...`、`/static/...`**：
   - 工具箱对手机端采用 **9000 单端口 Cookie 透明反代**（绝不改写子工具路径前缀），但**禁止占用工具箱保留前缀**：`/tb-api/`、`/tb-assets/`、`/tb-home`、`/go/`、`/tb-favicon.png`、`/manifest.json`。
   - 避免使用 `/api/tracks*`（已固定路由给 MusicMG 以保障跨应用后台听歌）。
5. **开启 CORS & 零外网依赖**：开启 `CORSMiddleware(allow_origins=["*"])`；前端资源全部本地打包或内联，**禁止依赖外网 CDN**，确保纯家庭局域网离线秒开。
6. **数据隔离持久化**：所有数据库/JSON/媒体文件必须存在自身 `data/` 目录内，支持随工具箱备份或单工具重置。

### B. 电脑端必须遵守的规则
1. **桌面独立窗口兼容**：电脑端在工具箱点击「打开应用」会以 Edge/Chrome `--app=http://127.0.0.1:<port>/?toolbox=...&theme=...` 独立无地址栏窗口打开，子工具应支持 `1024px+` 宽屏布局（也可同时保留自己的独立启动脚本）。
2. **主题自动同步**：启动时读取 URL 参数 `?theme=light|dark` 并同步应用暖纸亮色 / 深邃暗色主题（详见 `MOBILE_UI_SPEC.md`）。
3. **严禁自启重复监听同端口**：若工具箱已托管启动服务，切勿在子工具脚本里再次硬绑同一端口。

### C. 手机端必须遵守的规则（详见 [MOBILE_UI_SPEC.md](./MOBILE_UI_SPEC.md)）
1. **统一左上角 `← 工具箱` 返回胶囊 + 壳层关闭协议**：
   - 检测 `?toolbox=`、`sessionStorage('myappmg_toolbox_url')` 或 `window.parent !== window && window.parent.__MYAPPMG_SHELL__`。
   - 点击时优先调用 `window.parent.__MYAPPMG_SHELL__.closeApp()`（0ms 退回桌面且不中断后台音乐），否则跳转 `/tb-home`。
   - 若工具带底部 Tab 栏与「更多」抽屉，在「更多」抽屉内也放一个兜底的「返回工具箱」入口（仅工具箱启动时显示）。
2. **零横向溢出与安全区适配**：`viewport-fit=cover`，底部留出 `env(safe-area-inset-bottom)`，按钮触控高度 ≥ `44px`，严禁页面出现左右晃动滚动条。

---

## 五、桌面小组件声明式协议（可选，强烈推荐）

只要你的新工具在 `toolbox.json` 声明 `widget` 字段并实现 `GET /api/widget`，**无需修改 MyAppMG 一行代码**，即可自动出现在手机桌面「+ 小组件」库中，并原生支持 `1×2` / `1×4` / `2×2` / `2×4` 四种规格与桌面直接交互！

### `GET /api/widget` 返回格式
```json
{
  "title": "番茄专注",
  "value": "4 / 8 个",
  "subtitle": "今日已专注 100 分钟",
  "progress": 50,
  "accent": "#E11D48",
  "actions": [
    {
      "label": "+1 番茄",
      "method": "POST",
      "path": "/api/pomodoro/complete",
      "body": { "minutes": 25 }
    },
    {
      "label": "重置",
      "method": "POST",
      "path": "/api/pomodoro/reset"
    }
  ]
}
```
- 工具箱会通过 `/tb-api/plugin-api/{plugin_id}/api/widget` 代理拉取数据；
- 用户在桌面点击 `actions` 按钮时，工具箱自动通过 `/tb-api/plugin-api/{plugin_id}{action.path}` 发起请求并立即刷新小组件数据。

---

## 六、AppGenie 平台核心 API 速查（前缀 `/tb-api`）

| 分类 | Method | Path | 说明 |
| :--- | :--- | :--- | :--- |
| 系统 | `GET` | `/tb-api/health` | 平台健康探测 |
| 系统 | `GET` | `/tb-api/system/info` | 局域网 IP、Hyper-V NAT 状态、Tailscale HTTPS 与 Cloudflare 隧道状态 |
| 系统 | `GET / POST` | `/tb-api/system/autostart` | 查询/开关 Windows 开机静默自启动（`--minimized`） |
| 备份 | `GET / POST` | `/tb-api/system/backup-zip` / `restore-zip` | 整机配置/壁纸/许愿 App ZIP 备份与防误覆盖恢复（已加固路径穿越防护） |
| 设置 | `GET / PATCH` | `/tb-api/settings` | 读写平台设置（含 `mobile_icon_size`、`personal_habits`、`auto_apply_habits`） |
| 设置 | `POST` | `/tb-api/settings/habits/analyze` | 基于过往许愿与迭代指令提炼个人使用习惯（AI 提炼 + 本地规则兜底） |
| 安全 | `POST` | `/tb-api/auth/pin` | 校验公网 HTTPS 隧道访问 PIN 码并签发 30 天 HttpOnly Cookie |
| 插件 | `GET` | `/tb-api/plugins` | 获取全部插件、运行态、URL、`icon_ver` 图标版本戳与数据体积 |
| 插件 | `GET` | `/tb-api/plugins/{id}/icon` | 返回插件图标（`ETag` + `Cache-Control: no-cache, must-revalidate`） |
| 插件 | `POST` | `/tb-api/plugins/discover` / `validate` | 扫描目录并执行 8 项可用性校验 |
| 插件 | `POST` | `/tb-api/plugins/install` / `install-zip` | 本地目录注册或上传 `.zip` 压缩包一键解压安装（含 `app_id` 清洗与路径校验） |
| 插件 | `POST` | `/tb-api/plugins/{id}/start\|stop\|restart\|open-window` | 子服务托管启停与电脑端独立窗口打开 |
| 插件 | `POST` | `/tb-api/plugins/{id}/ensure-wish` | 为许愿池来源应用自动查找/补建许愿记录关联 |
| 插件 | `POST` | `/tb-api/plugins/start-all\|stop-all` | 并行批量启动/停止所有已启用工具 |
| 小组件 | `ANY` | `/tb-api/plugin-api/{id}/{subpath}` | 跨应用透明代理（供桌面小组件读写任意工具 API 与音频流） |
| 许愿池 | `GET / POST` | `/tb-api/wishes` | 查询按更新时间倒序的许愿列表 / 提交新愿望（支持多图 `image_data_urls`、思考深度、模型、可选小组件与 `@引用`） |
| 许愿池 | `GET` | `/tb-api/wishes/usage` / `models` | 查询本机 `agy` 周额度与 5 小时额度 / 可用 AI 模型与智能图标样式列表 |
| 许愿池 | `GET` | `/tb-api/wishes/{id}/logs` / `logs/download` | 获取完整无截断构建日志 / 下载 `.log` 文件 |
| 许愿池 | `POST` | `/tb-api/wishes/{id}/iterate\|autofix\|customize` | 多图增量迭代、AI 带日志修 Bug、改名换图标（`update_icon` 默认 `false` 保留原图，重绘自动备份 `.png.bak`） |
| 许愿池 | `POST / DELETE` | `/tb-api/wishes/{id}/widget` | 单独生成/重做或移除该应用的桌面小组件 |
| 许愿池 | `POST` | `/tb-api/wishes/{id}/recover\|retry\|cancel` | 意外中断后恢复可用、在原应用重试上次任务、或中止进程树 |
| 许愿池 | `GET / POST` | `/tb-api/wishes/{id}/versions\|rollback` | 查询多版本快照与 AI 更新日志时间线，并在任意历史版本间双向切换（同步刷新注册表元数据） |
| 许愿池 | `GET / POST` | `/tb-api/wishes/{id}/export-zip\|export-data\|reset-data` | 导出工具分享包、导出/重置单工具 `data/` 数据 |
| 代理 | `GET` | `/go/{plugin_id}` / `/tb-home` | 切换当前活动反代子工具 / 一键返回工具箱主页 |
