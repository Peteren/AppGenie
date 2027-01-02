import React, { useState } from 'react'
import {
  HelpCircle,
  Power,
  Puzzle,
  Wifi,
  ShieldCheck,
  Sparkles,
  Disc3,
  Cpu,
  LayoutGrid,
  HardDrive,
} from 'lucide-react'
import TechDocsView from './TechDocsView'

const SECTIONS = [
  {
    icon: Power,
    color: '#4F46E5',
    title: '1. 快速上手：电脑端托管与独立窗口',
    items: [
      '双击 release/MyAppMG/MyAppMG.exe 启动独立桌面版：关闭主窗口时默认最小化到右下角系统托盘，保持后台子服务与手机访问不断线；右键托盘图标可重新打开或彻底退出。',
      '电脑端在「应用广场」点击任意工具的「打开应用」，会以无浏览器地址栏的独立 App 窗口打开；若该服务尚未启动，工具箱会自动先拉起它，绝不产生端口冲突。',
      '在「插件」页顶部可一键「全部启动 / 全部停止」（也能顺带回收在工具箱外部手动启动的同端口服务），也可给常用工具勾选「随工具箱自启」。',
    ],
  },
  {
    icon: LayoutGrid,
    color: '#0071E3',
    title: '2. 手机 4×7 自由桌面、小组件与手势操作',
    items: [
      '多屏滑动与增删：手机端「应用」页支持左右滑动翻屏；点击底部圆点右侧的「+」可自由新增桌面屏（最多 8 屏），多余空屏可随时点击「删除此空屏」。',
      '添加与缩放小组件：点击底部「+ 小组件」，可选择 1×2 / 1×4 / 2×2 / 2×4 四种规格，自由添加系统时钟、MusicMG 随心听歌、喝水打卡以及支持标准协议的新工具小组件；进入「整理」模式点小组件右上角即可原地以左上角为基准改尺寸或移除。',
      '长按拖拽、跨屏与图标缩放：长按任意图标或小组件约 0.36 秒即可直接跟手移动，支持留空行自由排版；拖到屏幕左右边缘淡紫色光带处停顿约 0.4 秒会自动翻屏；将单个图标拖到另一图标正中心可合并为 2×2 毛玻璃文件夹；进入「整理」编辑模式后，上方浮层自带 42–72px 全局图标大小滑杆，且空白壁纸处左右划动可直接切屏。',
      '更新蓝点与强制刷新：许愿池新建或迭代上线的应用会在名称旁显示 iOS 风格蓝点（点开一次自动消失）。图标现已支持自动版本戳更新；如手机端/主屏幕仍显示旧缓存，可在「设置」顶部快捷卡片或电脑端侧栏底部点击「强制刷新」。',
      '添加到手机主屏幕：建议在手机浏览器点「添加到主屏幕」作为 PWA 使用；即使划掉后台重开，也会稳稳回到工具箱主页。',
    ],
  },
  {
    icon: Sparkles,
    color: '#8B5CF6',
    title: '3. App 许愿池：手机一句话让 AI 开发并上线',
    items: [
      '许愿 / 迭代双 Tab：顶部拆分「许愿」（额度监控栏、新建表单与完整历史记录）和「迭代」（专注展示所有可迭代的许愿池应用与搜索）；「插件」页卡片对许愿池来源应用也已补齐全部操作按钮，删掉记录也能自动补链继续迭代。',
      '新建与深度迭代：支持多张参考图（最多 6 张）、思考深度（low/medium/high/xhigh/max）与模型选择（自带档位后缀的模型会自动避免参数冲突）、跨应用 @引用、可选桌面小组件开关（也可上线后单独生成/重做/移除）以及智能渐变图标。',
      '完整日志、更新日志与版本回滚：每次生成/迭代都会保存完整无截断日志（支持搜索与下载 .log），并在卡片和版本历史中展示应用商店式「本版更新日志」与自动刷新的应用广场简介；「版本历史」支持在 v1 / v2 / v3 间随时双向切换。',
      '中断恢复与日常维护：若虚拟机/宿主机意外重启导致任务中断，卡片会保留全部操作按钮并提示「确认并恢复可用」与在原应用上「重试上次任务」；「改名/图标」默认保留原有专属图标（勾选重绘后才覆盖并自动备份 .png.bak），另提供「备份/重置数据」「AI 修 Bug」「导出包」与彻底删除。',
    ],
  },
  {
    icon: Disc3,
    color: '#EC4899',
    title: '4. 全局后台听歌与智能悬浮黑胶',
    items: [
      '无论从「本地音乐库」还是桌面「随心听歌」小组件点播放，划屏、切页或切去图书/豆瓣/许愿池小工具时音乐都会 0ms 无缝继续播放，且两处播放源自动互斥不会重音。',
      '当音乐库或桌面音乐小组件不在当前视野时，屏幕边缘会自动浮现可自由拖拽的旋转黑胶唱片（贴左右边自动半隐藏，点击展开迷你切歌窗）；回到有音乐小组件的桌面屏时自动避让隐藏。',
    ],
  },
  {
    icon: Wifi,
    color: '#2E8B57',
    title: '5. 手机连接、HTTPS 隧道与公网 PIN 码保护',
    items: [
      '进入「设置 → 手机连接与局域网中心」即可扫描二维码、开关 Cloudflare HTTPS 穿透隧道或填写宿主机局域网 IP；若本机已启用 Tailscale Serve，会自动优先识别为固定 HTTPS 地址（Tailscale HTTPS > Cloudflare 隧道 > 局域网 HTTP）。',
      '9000 单端口透明反代架构只需 1 条 HTTPS 隧道即可访问全部子工具，同时满足手机浏览器调用摄像头所需的 HTTPS 安全要求（BookMG 实时条码扫码可直接开启摄像头）。',
      '公网安全保护：开启 HTTPS 隧道时，强烈建议在同一页面设置 4~8 位「公网隧道访问 PIN 码」——仅外网隧道访问需要解锁（30 天免重复输），家里局域网和电脑本机完全免密直通。',
    ],
  },
  {
    icon: Puzzle,
    color: '#D97706',
    title: '6. 安装新工具与导入方式',
    items: [
      '在「插件」页点击「安装新工具」，支持三种方式：① 扫描本地目录 toolbox.json（自动执行 8 项可用性校验）；② 直接上传 .zip 工具压缩包一键解压校验上线；③ 手动填写注册信息。',
      '卸载插件仅从工具箱注册表移除，绝不删除你硬盘上的源码与 data/ 数据目录。',
    ],
  },
  {
    icon: HardDrive,
    color: '#0284C7',
    title: '7. 个人使用习惯、开机自启、壁纸与整机备份恢复',
    items: [
      '在「设置 → AI 与个人偏好 → 个人使用习惯」可一键分析提炼过往许愿与迭代指令（AI 提炼 + 本地规则兜底），支持手动编辑并开启「自动应用到所有新许愿与迭代」，减少反复叮嘱和返工。',
      '在「设置 → 名称、主题与桌面壁纸」可修改平台名称、切换暖纸亮色 / 深邃暗色（同步透传到子工具），并分别为电脑端和手机端上传独立桌面壁纸。',
      '在「设置 → 开机自启、整机备份与系统信息」可开启 Windows 开机静默自启动、点击「强制刷新页面与图标缓存」，或一键导出/恢复包含全部配置、壁纸与许愿 App 的 ZIP 备份包（原子写入防损坏，恢复前自动防覆盖校验）。',
    ],
  },
  {
    icon: ShieldCheck,
    color: '#DC2626',
    title: '8. 常见问题排查（FAQ）',
    items: [
      '手机局域网扫码一直加载？如工具箱运行在 Hyper-V 虚拟机（172.x 内网），请在「设置 → 手机连接」开启 HTTPS 隧道，或在宿主机配置 9000 端口转发并放行防火墙。',
      '某个工具启动失败或运行报错？在应用卡片点击终端图标查看实时日志；许愿池生成的小工具可直接点「AI 修 Bug」自动诊断。',
      '想自己开发新工具接入工具箱？点上方「技术说明」即可查看电脑端/手机端完整接入规范与小组件协议。',
    ],
  },
]

export default function HelpView({ initialSubTab = 'guide' }) {
  const [subTab, setSubTab] = useState(initialSubTab)

  return (
    <div className="space-y-5 max-w-5xl">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold m-0 flex items-center gap-2">
            {subTab === 'guide' ? (
              <><HelpCircle size={22} style={{ color: 'var(--accent)' }} /> 帮助与文档</>
            ) : (
              <><Cpu size={22} style={{ color: 'var(--accent)' }} /> 技术说明与开发规范</>
            )}
          </h1>
          <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
            {subTab === 'guide'
              ? '全面覆盖桌面托管、手机 4×7 小组件桌面、App 许愿池、安全备份与常见问题'
              : '完整解析单端口反代架构、追加新工具的双端开发规范、小组件协议与全量 API'}
          </p>
        </div>

        <div className="inline-flex p-1 rounded-xl self-start sm:self-auto" style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}>
          <button
            type="button"
            onClick={() => setSubTab('guide')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
            style={{
              backgroundColor: subTab === 'guide' ? 'var(--surface)' : 'transparent',
              color: subTab === 'guide' ? 'var(--accent)' : 'var(--ink-secondary)',
            }}
          >
            <HelpCircle size={14} /> 使用帮助
          </button>
          <button
            type="button"
            onClick={() => setSubTab('tech')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
            style={{
              backgroundColor: subTab === 'tech' ? 'var(--surface)' : 'transparent',
              color: subTab === 'tech' ? 'var(--accent)' : 'var(--ink-secondary)',
            }}
          >
            <Cpu size={14} /> 技术说明
          </button>
        </div>
      </div>

      {subTab === 'guide' ? (
        <div className="space-y-4 max-w-4xl">
          {SECTIONS.map((sec) => {
            const Icon = sec.icon
            return (
              <section key={sec.title} className="ui-card p-5 space-y-3">
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-8 h-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: `${sec.color}1A`, color: sec.color }}
                  >
                    <Icon size={17} />
                  </div>
                  <h2 className="text-base font-bold m-0">{sec.title}</h2>
                </div>
                <ul className="m-0 pl-5 space-y-2 text-xs md:text-sm leading-relaxed" style={{ color: 'var(--ink-secondary)' }}>
                  {sec.items.map((text, idx) => (
                    <li key={idx}>{text}</li>
                  ))}
                </ul>
              </section>
            )
          })}
        </div>
      ) : (
        <TechDocsView hideHeader={true} />
      )}
    </div>
  )
}
