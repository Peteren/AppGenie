import React from 'react'
import { Cpu, Layers, FolderTree, Code2, Smartphone, ShieldCheck, LayoutGrid, Monitor } from 'lucide-react'

const TOOL_SPECS = [
  {
    name: 'AppGenie (App 许愿池)',
    port: '9000',
    backend: 'Python 3.12 · FastAPI + Uvicorn + httpx + psutil + qrcode + pywebview/pystray',
    frontend: 'React 19 + Vite (tb-assets) + Tailwind CSS v4',
    storage: 'data/{plugins,settings,wishes}.json（原子写入） + wish_apps/ + wish_logs/',
    role: '主控平台：单端口反代、Tailscale/Cloudflare HTTPS、公网 PIN 保护、8 项校验/ZIP 安装、小组件代理、许愿池引擎与个人习惯注入',
  },
  {
    name: '私家书藏 (BookMG)',
    port: '8000',
    backend: 'Python 3.12 · FastAPI + SQLite FTS5 + 多语种元数据引擎',
    frontend: 'React + TypeScript + Vite + Tailwind CSS v4',
    storage: 'data/books.db + data/covers/',
    role: '多语种图书/杂志管理、3D 触控书柜、读书笔记、ISBN 手动录入与 /scan 横向扫码入库',
  },
  {
    name: '本地音乐库 (MusicMG)',
    port: '8765',
    backend: 'Python 3.12 · FastAPI + SQLite + mutagen + shazamio',
    frontend: '原生 HTML/CSS/JS + mobile-toolbox 适配层',
    storage: 'data/musicmg.db + 本地多目录音频文件',
    role: '本地播放器、流媒体听歌、手机极简播放页、桌面随心听歌小组件与全局悬浮黑胶后台播放',
  },
  {
    name: '豆瓣档案馆 (DoubanVault)',
    port: '8766',
    backend: 'Python 3.12 · FastAPI + SQLite FTS5 + Playwright',
    frontend: 'React + Vite + Tailwind CSS v3',
    storage: 'data/accounts/<id>/{douban.db, raw/, media/}',
    role: '19 模块豆瓣离线归档、数据分析热力图、人生时间轴、手机端暗色浏览',
  },
  {
    name: '许愿池生成工具 (Wish Apps)',
    port: '8800+',
    backend: 'Python 3.12 · FastAPI 单文件服务（复用工具箱 .venv）',
    frontend: '纯离线移动优先单页 Web UI（含双主题、返回胶囊与小组件接口）',
    storage: 'wish_apps/<id>/{app.py, data/, .snapshots/, .refs/}',
    role: '由本机 agy.exe 自动开发/带图迭代/自愈，支持多版本快照双向回滚与 ZIP 导出分享',
  },
]

const API_LIST = [
  ['GET', '/tb-api/health', '工具箱健康探测'],
  ['GET', '/tb-api/system/info', '获取局域网 IP、Hyper-V NAT、Tailscale HTTPS 与隧道状态'],
  ['GET / POST', '/tb-api/system/autostart', '查询或开关 Windows 开机静默自启动'],
  ['GET / POST', '/tb-api/system/backup-zip | restore-zip', '整机配置/壁纸/许愿 App ZIP 备份与防穿越恢复'],
  ['GET / PATCH', '/tb-api/settings', '读写设置（含 mobile_icon_size、personal_habits、auto_apply_habits）'],
  ['POST', '/tb-api/settings/habits/analyze', '一键提炼个人使用习惯（AI + 本地规则兜底）'],
  ['POST', '/tb-api/auth/pin', '校验公网 HTTPS 隧道访问 PIN 码（签发 30 天 HttpOnly Cookie）'],
  ['GET', '/tb-api/plugins', '获取全部工具、运行态、URL、icon_ver 版本戳与数据体积'],
  ['GET', '/tb-api/plugins/{id}/icon', '插件图标（ETag + Cache-Control: no-cache, must-revalidate）'],
  ['POST', '/tb-api/plugins/validate | install | install-zip', '8 项校验、目录注册与安全 ZIP 解压安装'],
  ['POST', '/tb-api/plugins/{id}/start|stop|restart|open-window', '子工具进程托管与电脑端独立 App 窗口启动'],
  ['POST', '/tb-api/plugins/{id}/ensure-wish', '许愿池应用删记录后自动补建关联'],
  ['ANY', '/tb-api/plugin-api/{id}/{subpath}', '跨应用透明代理（供桌面小组件直接交互与音频流播放）'],
  ['GET / POST', '/tb-api/wishes', '许愿列表（按更新时间倒序）/ 提交新愿望（多图、档位、模型、可选小组件）'],
  ['GET', '/tb-api/wishes/usage | models', '本机 agy 周/5h 额度监控与可用模型/图标样式列表'],
  ['GET', '/tb-api/wishes/{id}/logs | logs/download', '获取完整无截断日志或下载 .log 文件'],
  ['POST / DELETE', '/tb-api/wishes/{id}/widget', '单独生成/重做或移除桌面小组件'],
  ['POST', '/tb-api/wishes/{id}/recover | retry | cancel', '中断恢复可用、原应用重试上次任务或中止进程树'],
  ['GET / POST', '/tb-api/wishes/{id}/versions | rollback', '多版本快照与 AI 更新日志双向切换（同步刷新元数据）'],
  ['GET / POST', '/tb-api/wishes/{id}/export-data | reset-data', '单工具本地 data/ 数据备份导出与一键重置'],
  ['POST', '/tb-api/wishes/{id}/iterate|autofix|customize', '多图迭代、AI 带日志修复、改名换图标（update_icon 默认 false）'],
  ['GET', '/go/{plugin_id} | /tb-home', '写入反代 Cookie 进入子工具 / 清除状态返回工具箱主页'],
]

export default function TechDocsView({ hideHeader = false }) {
  return (
    <div className="space-y-6 max-w-5xl overflow-x-hidden">
      {!hideHeader && (
        <div>
          <h1 className="text-xl md:text-2xl font-bold m-0 flex items-center gap-2">
            <Cpu size={22} style={{ color: 'var(--accent)' }} /> 技术说明与开发规范
          </h1>
          <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
            完整解析 AppGenie 单端口反代架构、追加新工具的双端接入规则、小组件协议与全量 API
          </p>
        </div>
      )}

      {/* 1. Architecture */}
      <section className="ui-card p-5 space-y-3">
        <div className="flex items-center gap-2 font-bold text-base">
          <Layers size={18} style={{ color: 'var(--accent)' }} />
          <span>1. 整体运作原理</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs leading-relaxed">
          <div className="ui-subtle rounded-xl p-3.5">
            <div className="font-semibold mb-1">① 9000 单端口透明反代</div>
            <div style={{ color: 'var(--ink-secondary)' }}>
              工具箱自身路由隔离在 <code className="font-mono">/tb-api/*</code> 与 <code className="font-mono">/tb-assets/*</code>；访问 <code className="font-mono">/go/&lt;id&gt;</code> 后通过 Cookie 透明反代至对应子工具端口（完整保留 Range 音频流与 SSE），并可对公网隧道单独启用 PIN 码门禁。
            </div>
          </div>
          <div className="ui-subtle rounded-xl p-3.5">
            <div className="font-semibold mb-1">② 持久后台音频与智能黑胶</div>
            <div style={{ color: 'var(--ink-secondary)' }}>
              手机壳层保活 MusicMG iframe 并配合 <code className="font-mono">widgetMusicStore</code> 单例音频引擎，双向互斥防重音；当桌面音乐小组件与音乐库均不在当前屏时自动浮现可拖拽旋转黑胶。
            </div>
          </div>
          <div className="ui-subtle rounded-xl p-3.5">
            <div className="font-semibold mb-1">③ App 许愿池全自动流水线</div>
            <div style={{ color: 'var(--ink-secondary)' }}>
              后台队列锁串行调用本机 <code className="font-mono">agy.exe --print</code>（自带档位后缀模型自动跳过 <code className="font-mono">--effort</code> 防冲突），预建 <code className="font-mono">toolbox.json</code> 与智能图标（<code className="font-mono">wish_icons.py</code>），支持个人习惯注入、完整日志落盘、原子写入与中断恢复。
            </div>
          </div>
        </div>
      </section>

      {/* 2. Tool Specs Table */}
      <section className="ui-card p-5 space-y-3">
        <div className="flex items-center gap-2 font-bold text-base">
          <FolderTree size={18} style={{ color: 'var(--accent)' }} />
          <span>2. 平台与各小工具技术规格总览</span>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs min-w-[560px]">
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)', color: 'var(--ink-secondary)' }}>
                <th className="py-2 pr-3">模块</th>
                <th className="py-2 pr-3">端口</th>
                <th className="py-2 pr-3">后端技术栈</th>
                <th className="py-2 pr-3">前端技术栈</th>
                <th className="py-2">数据存储与职责</th>
              </tr>
            </thead>
            <tbody>
              {TOOL_SPECS.map((t) => (
                <tr key={t.name} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td className="py-2.5 pr-3 font-semibold whitespace-nowrap">{t.name}</td>
                  <td className="py-2.5 pr-3 font-mono">{t.port}</td>
                  <td className="py-2.5 pr-3" style={{ color: 'var(--ink-secondary)' }}>{t.backend}</td>
                  <td className="py-2.5 pr-3" style={{ color: 'var(--ink-secondary)' }}>{t.frontend}</td>
                  <td className="py-2.5" style={{ color: 'var(--ink-secondary)' }}>
                    <div className="font-mono text-[11px] break-all">{t.storage}</div>
                    <div>{t.role}</div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* 3. Desktop & Mobile Rules for Adding New Tools */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="ui-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-base">
            <Monitor size={18} style={{ color: 'var(--accent)' }} />
            <span>3. 新工具接入规则：后端与电脑端</span>
          </div>
          <ul className="m-0 pl-4 space-y-2 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            <li><strong>动态监听</strong>：服务端必须监听 <code className="font-mono">0.0.0.0</code> 并接收 <code className="font-mono">--host {'{host}'} --port {'{port}'}</code>，端口建议 <code className="font-mono">8000~8990</code>（避开 9000）。</li>
            <li><strong>必备端点与防缓存</strong>：提供 <code className="font-mono">GET /api/health</code> 返回 200 JSON；首页 <code className="font-mono">GET /</code> 响应头加 <code className="font-mono">Cache-Control: no-cache</code>；开启 CORS。</li>
            <li><strong>保留路由禁区</strong>：禁止占用 <code className="font-mono">/tb-api/</code>、<code className="font-mono">/tb-assets/</code>、<code className="font-mono">/tb-home</code>、<code className="font-mono">/go/</code> 与 <code className="font-mono">/api/tracks*</code>。</li>
            <li><strong>纯离线零 CDN</strong>：前端资源全部本地打包或内联，保证纯局域网无外网环境也能秒开。</li>
            <li><strong>电脑独立窗口</strong>：支持 1024px+ 宽屏布局；所有业务数据持久化到自身 <code className="font-mono">data/</code> 目录。</li>
          </ul>
        </section>

        <section className="ui-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-base">
            <Smartphone size={18} style={{ color: 'var(--accent)' }} />
            <span>4. 新工具接入规则：手机端 UI 规范</span>
          </div>
          <ul className="m-0 pl-4 space-y-2 text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            <li><strong>左上角返回胶囊</strong>：手机端顶栏最左上角放置 <code className="font-mono">← 工具箱</code>（仅工具箱启动时显示），点击优先调用 <code className="font-mono">window.parent.__MYAPPMG_SHELL__.closeApp()</code>，兜底跳 <code className="font-mono">/tb-home</code>；若有「更多」抽屉也在抽屉底部放兜底入口。</li>
            <li><strong>双主题同步</strong>：读取 <code className="font-mono">?theme=light|dark</code>，亮色暖纸（<code className="font-mono">#F5F2EB/#FCFAF6</code>），暗色深邃（<code className="font-mono">#0F1117/#181B24</code>）。</li>
            <li><strong>防溢出与安全区</strong>：声明 <code className="font-mono">viewport-fit=cover</code>，适配 <code className="font-mono">env(safe-area-inset-bottom)</code>，按钮高度 ≥ 44px，严禁横向滚动溢出。</li>
            <li><strong>原生图标规格</strong>：提供 <code className="font-mono">assets/&lt;id&gt;.png</code>（512×512 透明底圆角矩形，四周留 24px 透明边距），与 4 列桌面完美对齐。</li>
          </ul>
        </section>
      </div>

      {/* 4. Structure, Validation & Declarative Widget Protocol */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <section className="ui-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-base">
            <ShieldCheck size={18} style={{ color: 'var(--accent)' }} />
            <span>5. 标准目录结构与 8 项导入校验</span>
          </div>
          <pre
            className="m-0 p-3 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed"
            style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}
          >{`MyNewTool/
├── toolbox.json          # 【必填】标准插件清单（可含 widget 字段）
├── assets/<id>.png       # 【推荐】512×512 圆角图标
├── .venv/Scripts/python.exe
├── app.py / backend/     # FastAPI 服务（含 /api/health）
├── static/ / dist/       # 零 CDN 响应式前端
└── data/                 # 工具自有持久化数据目录`}</pre>
          <div className="text-xs leading-relaxed space-y-1" style={{ color: 'var(--ink-secondary)' }}>
            <div><strong>自动执行 8 项校验</strong>：目录存在性 · <code className="font-mono">toolbox.json</code> 合法性 · 必填字段 · ID 规范（2~32位小写） · <code className="font-mono">cwd</code> 存在性 · 启动命令可执行 · 端口零冲突 · <code className="font-mono">/api/health</code> 与 <code className="font-mono">data_dir</code>。</div>
          </div>
        </section>

        <section className="ui-card p-5 space-y-3">
          <div className="flex items-center gap-2 font-bold text-base">
            <LayoutGrid size={18} style={{ color: 'var(--accent)' }} />
            <span>6. 桌面小组件声明式协议（可选）</span>
          </div>
          <div className="text-xs leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
            在 <code className="font-mono">toolbox.json</code> 增加 <code className="font-mono">"widget": {'{"title":"...", "endpoint":"/api/widget"}'}</code>，并让 <code className="font-mono">GET /api/widget</code> 返回如下 JSON，即可自动出现在手机桌面「+ 小组件」库中并支持 4 种规格：
          </div>
          <pre
            className="m-0 p-3 rounded-xl font-mono text-[11px] overflow-x-auto leading-relaxed"
            style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}
          >{`{
  "title": "番茄专注",
  "value": "4 / 8 个",
  "subtitle": "今日已专注 100 分钟",
  "progress": 50,
  "accent": "#E11D48",
  "actions": [
    { "label": "+1 番茄", "method": "POST", "path": "/api/complete" }
  ]
}`}</pre>
        </section>
      </div>

      {/* 5. Core APIs (mobile-safe stacked layout, zero horizontal overflow!) */}
      <section className="ui-card p-5 space-y-3">
        <div className="flex items-center gap-2 font-bold text-base">
          <Code2 size={18} style={{ color: 'var(--accent)' }} />
          <span>7. 工具箱核心 API 速查（完整文档见 docs/ 目录）</span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
          {API_LIST.map(([method, path, desc]) => (
            <div key={path} className="ui-subtle rounded-lg px-2.5 py-2 flex flex-col gap-0.5 min-w-0">
              <div className="flex items-center gap-1.5 flex-wrap min-w-0">
                <span className="font-mono font-bold text-[11px] shrink-0" style={{ color: 'var(--accent)' }}>{method}</span>
                <span className="font-mono text-[11px] break-all">{path}</span>
              </div>
              <span className="text-[11px] leading-snug break-words" style={{ color: 'var(--ink-secondary)' }}>{desc}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  )
}
