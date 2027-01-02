import React, { useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import {
  Sparkles,
  Send,
  Loader2,
  CheckCircle2,
  XCircle,
  Terminal,
  Trash2,
  ExternalLink,
  Pencil,
  Square,
  X,
  RotateCcw,
  Wrench,
  Download,
  Palette,
  ImagePlus,
  History,
  Database,
  AlertTriangle,
  ChevronDown,
  ChevronUp,
  Shuffle,
  Zap,
  RefreshCw,
  Gauge,
  LayoutGrid,
  Copy,
  FileText,
  RotateCw,
} from 'lucide-react'
import { api } from '../api'
import { WISH_IDEAS, pickRandomIdeas } from '../data/wishIdeas'

const ACCENT_PRESETS = [
  { hex: '#8B5CF6', label: '紫罗兰' },
  { hex: '#4F46E5', label: '靛蓝' },
  { hex: '#0071E3', label: '晴空蓝' },
  { hex: '#2E8B57', label: '翡翠绿' },
  { hex: '#EA580C', label: '暖橙' },
  { hex: '#E11D48', label: '玫瑰红' },
]

const EFFORT_OPTIONS = [
  { id: 'low', label: '快速 (low)' },
  { id: 'medium', label: '均衡·推荐 (medium)' },
  { id: 'high', label: '深度 (high)' },
  { id: 'xhigh', label: '超深·复刻/3D (xhigh)' },
  { id: 'max', label: '极限 (max)' },
]

const DEFAULT_ICON_STYLES = [
  { id: 'auto', label: '智能匹配' },
  { id: 'chat', label: '聊天/社交' },
  { id: 'music', label: '音乐/唱片' },
  { id: 'game', label: '游戏/街机' },
  { id: 'phone', label: '手机/复古' },
  { id: 'camera', label: '相机/相册' },
  { id: 'ledger', label: '记账/理财' },
  { id: 'timer', label: '计时/番茄' },
  { id: 'water', label: '喝水/饮品' },
  { id: 'muyu', label: '木鱼/解压' },
  { id: 'book', label: '书本/笔记' },
  { id: 'food', label: '美食/转盘' },
  { id: 'calendar', label: '日历/天气' },
  { id: 'calc', label: '计算/工具' },
  { id: 'fitness', label: '运动/健康' },
  { id: 'shield', label: '密码/安全' },
  { id: 'monogram', label: '首字徽章' },
  { id: 'sparkle', label: '星光' },
]

const BOOST_MEMES = [
  '⚡ 灵力 +1！',
  '🧋 给AI大人递奶茶',
  '🔥 算力超频 300%！',
  '🪵 赛博木鱼 +1 功德',
  '💨 显卡冒烟啦！',
  '✨ 燃烧吧小宇宙！',
  '📣 催更波纹疾走！',
  '👀 AI大人别摸鱼！',
  '🪄 魔法咏唱加速中',
  '⚛️ 量子纠缠提速！',
  '💥 精神注入！！',
  '🌟 欧皇附体 +100%',
  '🎮 搓出必杀技！',
  '🚀 曲率引擎启动！',
  '💰 虚拟加班费 +100',
  '🧠 脑洞过载警告！',
]

function getBoostRank(count) {
  if (count >= 50) return '👑 光速催更神'
  if (count >= 30) return '🔥 赛博超频大师'
  if (count >= 15) return '⚡ AI大人头号护法'
  if (count >= 5) return '🧋 合格应援团'
  return ''
}

function formatResetTime(iso) {
  if (!iso) return ''
  try {
    const d = new Date(iso)
    if (Number.isNaN(d.getTime())) return ''
    const now = new Date()
    const diffMs = d.getTime() - now.getTime()
    if (diffMs <= 0) return '即将重置'
    const diffMin = Math.round(diffMs / 60000)
    if (diffMin < 60) return `${diffMin}分钟后重置`
    const diffH = Math.floor(diffMin / 60)
    if (diffH < 24) return `${diffH}小时${diffMin % 60}分后重置`
    const mm = String(d.getMonth() + 1).padStart(2, '0')
    const dd = String(d.getDate()).padStart(2, '0')
    const hh = String(d.getHours()).padStart(2, '0')
    const mi = String(d.getMinutes()).padStart(2, '0')
    return `${mm}/${dd} ${hh}:${mi} 重置`
  } catch {
    return ''
  }
}

function quotaColor(pct) {
  if (pct >= 50) return 'var(--success)'
  if (pct >= 20) return 'var(--warn)'
  return 'var(--danger)'
}

function modelHasEffortSuffix(modelId) {
  return /-(none|low|medium|high|xhigh|max)$/i.test(String(modelId || '').trim())
}

const STEP_INDEX = {
  generating: 1,
  validating: 2,
  deploying: 3,
  done: 4,
}

export default function WishPoolView({
  wishes,
  plugins = [],
  agyAvailable,
  onWishCreated,
  onRefresh,
  onOpenAppById,
  onGoHome,
  onNotify,
  initialSubTab = 'wish',
  externalAction = null,
  onExternalActionHandled,
}) {
  const [subTab, setSubTab] = useState(initialSubTab || 'wish')
  const [iterateSearch, setIterateSearch] = useState('')
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')
  const [refImages, setRefImages] = useState([])
  const [accent, setAccent] = useState('#8B5CF6')
  const [iconStyle, setIconStyle] = useState('auto')
  const [effort, setEffort] = useState(() => localStorage.getItem('wish_effort') || 'medium')
  const [model, setModel] = useState(() => localStorage.getItem('wish_model') || '')
  const [includeWidget, setIncludeWidget] = useState(false)
  const [widgetDesc, setWidgetDesc] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState('')

  // Account quota & available models
  const [usage, setUsage] = useState(null)
  const [usageLoading, setUsageLoading] = useState(false)
  const [models, setModels] = useState([])
  const [iconStyles, setIconStyles] = useState(DEFAULT_ICON_STYLES)

  const [historyCollapsed, setHistoryCollapsed] = useState(false)
  const [expandedPrompts, setExpandedPrompts] = useState({})
  const [expandedChangelogs, setExpandedChangelogs] = useState({})

  // Modals
  const [iterateTarget, setIterateTarget] = useState(null)
  const [iteratePrompt, setIteratePrompt] = useState('')
  const [iterateImages, setIterateImages] = useState([])
  const [iterateEffort, setIterateEffort] = useState('high')
  const [iterateModel, setIterateModel] = useState('')
  const [iterateBusy, setIterateBusy] = useState(false)

  const [widgetTarget, setWidgetTarget] = useState(null)
  const [widgetModalDesc, setWidgetModalDesc] = useState('')
  const [widgetModalEffort, setWidgetModalEffort] = useState('medium')
  const [widgetModalModel, setWidgetModalModel] = useState('')
  const [widgetBusy, setWidgetBusy] = useState(false)

  const [customTarget, setCustomTarget] = useState(null)
  const [customTitle, setCustomTitle] = useState('')
  const [customAccent, setCustomAccent] = useState('#8B5CF6')
  const [customIconStyle, setCustomIconStyle] = useState('auto')
  const [customUpdateIcon, setCustomUpdateIcon] = useState(false)
  const [customBusy, setCustomBusy] = useState(false)

  const [versionsModal, setVersionsModal] = useState(null)
  const [versionsBusy, setVersionsBusy] = useState(false)

  const [logModal, setLogModal] = useState(null) // { wish, lines, total, loading, filter }
  const logBodyRef = useRef(null)

  const [statusFilter, setStatusFilter] = useState('all')
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000))
  const [randomIdeas, setRandomIdeas] = useState(() => pickRandomIdeas(5))
  const [boostMap, setBoostMap] = useState({})
  const [boostShieldMap, setBoostShieldMap] = useState({})
  const lastBoostAtRef = useRef({})
  const prevWorkingRef = useRef({})

  const fetchUsage = async (force = false) => {
    setUsageLoading(true)
    try {
      const res = await api.getWishUsage(force)
      setUsage(res)
    } catch {
      setUsage({ available: false, groups: [], error: '额度查询失败' })
    } finally {
      setUsageLoading(false)
    }
  }

  useEffect(() => {
    if (!agyAvailable) return
    void fetchUsage(false)
    void api.getWishModels(false).then((res) => {
      if (Array.isArray(res?.models)) setModels(res.models)
      if (Array.isArray(res?.icon_styles) && res.icon_styles.length > 0) setIconStyles(res.icon_styles)
    }).catch(() => {})
  }, [agyAvailable])

  useEffect(() => {
    localStorage.setItem('wish_effort', effort)
  }, [effort])
  useEffect(() => {
    localStorage.setItem('wish_model', model)
  }, [model])

  // Sync sub-tab when navigated from outside (e.g., Plugin Management)
  useEffect(() => {
    if (externalAction?.nonce) {
      setSubTab('iterate')
      const target =
        externalAction.wish ||
        wishes.find((x) => x.id === externalAction.wishId) ||
        wishes.find((x) => x.app_id === externalAction.appId)
      if (target) {
        if (externalAction.type === 'iterate') {
          setIterateTarget(target)
          setIteratePrompt('')
          setIterateImages([])
          setIterateEffort(target.effort || effort || 'high')
          setIterateModel(target.model || model || '')
        } else if (externalAction.type === 'widget') {
          setWidgetTarget(target)
          setWidgetModalDesc(target.widget_desc || '')
          setWidgetModalEffort(target.effort || effort || 'medium')
          setWidgetModalModel(target.model || model || '')
        } else if (externalAction.type === 'customize') {
          setCustomTarget(target)
          setCustomTitle(target.title || '')
          setCustomAccent(target.accent || '#8B5CF6')
          setCustomIconStyle(target.icon_style || 'auto')
          setCustomUpdateIcon(false)
        } else if (externalAction.type === 'versions') {
          void openVersionsModal(target)
        } else if (externalAction.type === 'logs') {
          void openFullLogModal(target)
        }
      }
      onExternalActionHandled?.()
    }
  }, [externalAction?.nonce])

  // Detect when an actively boosted wish finishes -> brief anti-mistap shield
  useEffect(() => {
    const prev = prevWorkingRef.current
    const next = {}
    let finishedAny = false
    for (const w of wishes) {
      const working = ['generating', 'validating', 'deploying'].includes(w.status)
      next[w.id] = working
      if (prev[w.id] && !working) {
        finishedAny = true
        const lastTap = lastBoostAtRef.current[w.id] || 0
        const count = boostMap[w.id]?.count || 0
        if (count > 0 && Date.now() - lastTap < 4000) {
          setBoostShieldMap((m) => ({ ...m, [w.id]: count }))
          setTimeout(() => {
            setBoostShieldMap((m) => {
              const copy = { ...m }
              delete copy[w.id]
              return copy
            })
          }, 2200)
        }
      }
    }
    prevWorkingRef.current = next
    if (finishedAny && agyAvailable) {
      void fetchUsage(true)
    }
  }, [wishes, boostMap, agyAvailable])

  useEffect(() => {
    const hasWorking = wishes.some((w) => ['generating', 'validating', 'deploying'].includes(w.status))
    if (!hasWorking) return
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000)
    return () => clearInterval(t)
  }, [wishes])

  const handleBoostClick = (wishId) => {
    lastBoostAtRef.current[wishId] = Date.now()
    const meme = BOOST_MEMES[Math.floor(Math.random() * BOOST_MEMES.length)]
    const colors = ['#F43F5E', '#8B5CF6', '#EC4899', '#F59E0B', '#06B6D4', '#10B981']
    const pop = {
      id: `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      text: meme,
      left: 18 + Math.random() * 64,
      color: colors[Math.floor(Math.random() * colors.length)],
    }
    setBoostMap((prev) => {
      const cur = prev[wishId] || { count: 0, pops: [], shakeKey: 0 }
      return {
        ...prev,
        [wishId]: {
          count: cur.count + 1,
          pops: [...cur.pops.slice(-7), pop],
          shakeKey: cur.shakeKey + 1,
        },
      }
    })
    setTimeout(() => {
      setBoostMap((prev) => {
        const cur = prev[wishId]
        if (!cur) return prev
        return {
          ...prev,
          [wishId]: { ...cur, pops: cur.pops.filter((p) => p.id !== pop.id) },
        }
      })
    }, 900)
  }

  const pluginsById = React.useMemo(() => {
    const map = {}
    for (const p of plugins) map[p.id] = p
    return map
  }, [plugins])

  const readImageFiles = (fileList, setter) => {
    const files = Array.from(fileList || []).filter((f) => f && f.type.startsWith('image/'))
    if (files.length === 0) {
      setErr('请选择图片文件（PNG / JPG / WebP）')
      return
    }
    const oversized = files.find((f) => f.size > 10 * 1024 * 1024)
    if (oversized) {
      setErr(`图片「${oversized.name}」超过 10MB，请压缩后再试`)
      return
    }
    Promise.all(
      files.slice(0, 6).map(
        (file) =>
          new Promise((resolve) => {
            const reader = new FileReader()
            reader.onload = () => resolve(String(reader.result || ''))
            reader.onerror = () => resolve('')
            reader.readAsDataURL(file)
          })
      )
    ).then((urls) => {
      const valid = urls.filter(Boolean)
      if (valid.length > 0) {
        setter((prev) => [...prev, ...valid].slice(0, 6))
      }
    })
  }

  const handleSubmit = async (e) => {
    e.preventDefault()
    if (!prompt.trim()) {
      setErr('请先写下你想要什么样的小工具')
      return
    }
    setErr('')
    setSubmitting(true)
    try {
      const res = await api.createWish({
        title: title.trim(),
        prompt: prompt.trim(),
        mode: 'agy',
        accent,
        icon_style: iconStyle,
        effort,
        model,
        include_widget: includeWidget,
        widget_desc: includeWidget ? widgetDesc.trim() : '',
        image_data_urls: refImages,
      })
      setTitle('')
      setPrompt('')
      setRefImages([])
      setWidgetDesc('')
      onWishCreated?.(res.wish)
    } catch (e2) {
      setErr(e2.message)
    } finally {
      setSubmitting(false)
    }
  }

  const handleIterateSubmit = async (e) => {
    e.preventDefault()
    if (!iterateTarget || !iteratePrompt.trim()) return
    setIterateBusy(true)
    try {
      await api.iterateWish(iterateTarget.id, {
        prompt: iteratePrompt.trim(),
        effort: iterateEffort,
        model: iterateModel,
        image_data_urls: iterateImages,
      })
      setIterateTarget(null)
      setIteratePrompt('')
      setIterateImages([])
      onRefresh()
    } catch (e2) {
      alert(e2.message)
    } finally {
      setIterateBusy(false)
    }
  }

  const handleWidgetSubmit = async (e) => {
    e.preventDefault()
    if (!widgetTarget) return
    setWidgetBusy(true)
    try {
      await api.generateWishWidget(widgetTarget.id, {
        widget_desc: widgetModalDesc.trim(),
        effort: widgetModalEffort,
        model: widgetModalModel,
      })
      setWidgetTarget(null)
      setWidgetModalDesc('')
      onRefresh()
    } catch (e2) {
      alert(e2.message)
    } finally {
      setWidgetBusy(false)
    }
  }

  const handleCustomizeSubmit = async (e) => {
    e.preventDefault()
    if (!customTarget || !customTitle.trim()) return
    setCustomBusy(true)
    try {
      await api.customizeWish(customTarget.id, {
        title: customTitle.trim(),
        accent: customAccent,
        icon_style: customIconStyle,
        update_icon: customUpdateIcon,
      })
      if (customUpdateIcon) api.bumpIconBust()
      setCustomTarget(null)
      onRefresh()
    } catch (e2) {
      alert(e2.message)
    } finally {
      setCustomBusy(false)
    }
  }

  const openVersionsModal = async (wish) => {
    setVersionsBusy(true)
    try {
      const res = await api.listWishVersions(wish.id)
      setVersionsModal({ wish, current_version: res.current_version, versions: res.versions || [] })
    } catch (e2) {
      alert(e2.message)
    } finally {
      setVersionsBusy(false)
    }
  }

  const openFullLogModal = async (wish) => {
    setLogModal({ wish, lines: wish.logs || [], total: wish.log_count || (wish.logs || []).length, loading: true, filter: '' })
    try {
      const res = await api.getWishLogs(wish.id)
      setLogModal((cur) =>
        cur && cur.wish.id === wish.id
          ? { ...cur, lines: res.lines || [], total: res.total ?? (res.lines || []).length, loading: false }
          : cur
      )
    } catch (e2) {
      setLogModal((cur) => (cur ? { ...cur, loading: false } : cur))
    }
  }

  const filteredWishes = wishes.filter((w) => {
    if (statusFilter === 'done') return w.status === 'done'
    if (statusFilter === 'active') return ['generating', 'validating', 'deploying'].includes(w.status)
    return true
  })

  // Dedicated "迭代" list: all WishPool apps that still exist OR are working/failed (so interrupted tasks are always manageable)
  const iterateWishes = wishes.filter((w) => {
    const live = pluginsById[w.app_id]
    const isWorking = ['generating', 'validating', 'deploying'].includes(w.status)
    const eligible = Boolean(live) || isWorking || w.status === 'failed'
    if (!eligible) return false
    const q = iterateSearch.trim().toLowerCase()
    if (!q) return true
    return (
      (w.title || '').toLowerCase().includes(q) ||
      (w.app_id || '').toLowerCase().includes(q) ||
      (w.prompt || '').toLowerCase().includes(q)
    )
  })

  const notify = (msg) => {
    if (onNotify) onNotify(msg)
    else alert(msg)
  }

  const handleRecoverWish = async (w) => {
    try {
      await api.recoverWish(w.id)
      notify(`已确认并恢复「${w.title}」为可用状态`)
      onRefresh()
    } catch (e2) {
      alert(e2.message)
    }
  }

  const handleRetryWish = async (w) => {
    if (!window.confirm(`确定基于「${w.title}」重新执行上次任务吗？（将在原应用上继续，不会新建另一个 App）`)) return
    try {
      await api.retryWish(w.id)
      notify(`已重新启动「${w.title}」的上次任务`)
      onRefresh()
    } catch (e2) {
      alert(e2.message)
    }
  }

  const renderWishCard = (w) => {
              const isWorking = ['generating', 'validating', 'deploying'].includes(w.status)
              const isDone = w.status === 'done'
              const isFail = w.status === 'failed'
              const livePlugin = pluginsById[w.app_id]
              const isDeleted = isDone && !livePlugin
              const canOperateApp = Boolean(livePlugin) && (isDone || isFail)
              const isOfflineWarning = isDone && livePlugin && !livePlugin.status?.running
              const hasWidget = Boolean(livePlugin?.widget)
              const stepNum = STEP_INDEX[w.status] || 0
              const elapsed = isWorking && w.started_ts ? Math.max(1, nowSec - Math.floor(w.started_ts)) : 0
              const boost = boostMap[w.id] || { count: 0, pops: [], shakeKey: 0 }
              const boostRank = getBoostRank(boost.count)
              const shieldCount = boostShieldMap[w.id] || 0
              const totalLogCount = w.log_count || (w.logs || []).length

              return (
                <div key={w.id} className="ui-card p-4 space-y-2.5">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className="w-2.5 h-2.5 rounded-full shrink-0"
                          style={{ backgroundColor: isDeleted ? 'var(--ink-muted)' : (w.accent || '#8B5CF6') }}
                        />
                        <span className={`font-bold text-sm ${isDeleted ? 'line-through opacity-60' : ''}`}>
                          {w.title}
                        </span>
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-500">
                          v{w.version || 1}
                        </span>
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1"
                          style={{
                            backgroundColor: isDeleted
                              ? 'var(--surface-subtle)'
                              : isDone
                                ? 'var(--success-soft)'
                                : isFail
                                  ? 'var(--danger-soft)'
                                  : 'var(--accent-soft)',
                            color: isDeleted
                              ? 'var(--ink-muted)'
                              : isDone
                                ? 'var(--success)'
                                : isFail
                                  ? 'var(--danger)'
                                  : 'var(--accent)',
                          }}
                        >
                          {isWorking && <Loader2 size={11} className="animate-spin" />}
                          {isDone && !isDeleted && <CheckCircle2 size={11} />}
                          {isFail && <XCircle size={11} />}
                          {isDeleted
                            ? '已删除'
                            : isDone
                              ? '已上线'
                              : isFail
                                ? (w.status_text || '失败')
                                : `${w.status_text}${elapsed ? ` (${elapsed}s)` : ''}`}
                        </span>
                        <span className="text-[11px] font-mono" style={{ color: 'var(--ink-muted)' }}>
                          :{w.port}
                        </span>
                        {w.effort && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded font-mono" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-muted)' }}>
                            {w.effort}
                          </span>
                        )}
                        {hasWidget && !isDeleted && (
                          <span className="text-[10px] px-1.5 py-0.5 rounded inline-flex items-center gap-0.5" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                            <LayoutGrid size={10} /> 小组件
                          </span>
                        )}
                        {isOfflineWarning && (
                          <span
                            className="px-2 py-0.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1"
                            style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
                          >
                            <AlertTriangle size={11} /> 服务未运行
                          </span>
                        )}
                      </div>

                      {w.updated_at && (
                        <div className="text-[10px] font-mono mt-0.5" style={{ color: 'var(--ink-muted)' }}>
                          最近更新：{w.updated_at}
                        </div>
                      )}

                      {/* App Store-style AI Release Notes / Changelog */}
                      {w.changelog && (
                        <div
                          className="mt-2 px-3 py-2 rounded-xl text-xs space-y-1"
                          style={{ backgroundColor: 'var(--success-soft)', border: '1px solid rgba(16,185,129,0.2)' }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold inline-flex items-center gap-1" style={{ color: 'var(--success)' }}>
                              <FileText size={12} /> 本版更新日志（v{w.version || 1}）
                            </span>
                            {(w.changelog.length > 140 || w.changelog.split('\n').length > 3) && (
                              <button
                                type="button"
                                onClick={() => setExpandedChangelogs((m) => ({ ...m, [w.id]: !m[w.id] }))}
                                className="text-[10px] cursor-pointer"
                                style={{ color: 'var(--success)' }}
                              >
                                {expandedChangelogs[w.id] ? '收起' : '展开'}
                              </button>
                            )}
                          </div>
                          <p
                            className={`m-0 whitespace-pre-line leading-relaxed text-[11px] ${
                              !expandedChangelogs[w.id] ? 'line-clamp-3' : ''
                            }`}
                            style={{ color: 'var(--ink)' }}
                          >
                            {w.changelog}
                          </p>
                        </div>
                      )}

                      {(() => {
                        const text = w.prompt || ''
                        const isLong = text.length > 140 || text.split('\n').length > 3
                        const isExpanded = Boolean(expandedPrompts[w.id])
                        return (
                          <div className="mt-1.5">
                            <p
                              className={`text-xs m-0 whitespace-pre-line ${isLong && !isExpanded ? 'line-clamp-2' : ''}`}
                              style={{ color: 'var(--ink-secondary)' }}
                            >
                              {text}
                            </p>
                            {isLong && (
                              <button
                                type="button"
                                onClick={() => setExpandedPrompts((m) => ({ ...m, [w.id]: !m[w.id] }))}
                                className="text-[11px] font-medium mt-0.5 cursor-pointer"
                                style={{ color: 'var(--accent)' }}
                              >
                                {isExpanded ? '收起需求记录' : '展开完整需求记录'}
                              </button>
                            )}
                          </div>
                        )
                      })()}
                    </div>

                    <button
                      onClick={async () => {
                        const msg = isDone || livePlugin
                          ? `确定彻底删除「${w.title}」吗？（将停止服务、从工具箱卸载并删除生成的项目目录）`
                          : `确定删除「${w.title}」的许愿记录并清理目录吗？`
                        if (!window.confirm(msg)) return
                        await api.deleteWish(w.id, true)
                        onRefresh()
                      }}
                      className="p-1.5 rounded-lg cursor-pointer shrink-0"
                      style={{ color: 'var(--danger)' }}
                      title="彻底删除（含卸载与清理文件）"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>

                  {/* 4-Step Visual Progress Bar + Anime Boost Button while running */}
                  {isWorking && (
                    <div className="space-y-2.5 pt-1">
                      <div className="grid grid-cols-4 gap-1.5 text-[10px] text-center">
                        {['1.AI开发', '2.规范校验', '3.自动部署', '4.上线就绪'].map((label, idx) => {
                          const active = stepNum >= idx + 1
                          return (
                            <div key={label} className="space-y-1">
                              <div
                                className="h-1.5 rounded-full transition-all"
                                style={{ backgroundColor: active ? (w.accent || 'var(--accent)') : 'var(--border)' }}
                              />
                              <div style={{ color: active ? 'var(--ink)' : 'var(--ink-muted)' }}>{label}</div>
                            </div>
                          )
                        })}
                      </div>

                      <div className="relative pt-1 pb-0.5 flex flex-wrap items-center gap-2 select-none">
                        <div className="relative inline-block">
                          {boost.pops.map((p) => (
                            <span
                              key={p.id}
                              className="wish-boost-float pointer-events-none absolute -top-2 whitespace-nowrap text-xs font-extrabold drop-shadow-sm z-20"
                              style={{ left: `${p.left}%`, color: p.color }}
                            >
                              {p.text}
                            </span>
                          ))}
                          <button
                            key={boost.shakeKey}
                            type="button"
                            onClick={() => handleBoostClick(w.id)}
                            className={`px-3.5 py-2 rounded-xl text-xs font-bold inline-flex items-center gap-1.5 cursor-pointer active:scale-95 transition-transform shadow-sm ${
                              boost.shakeKey > 0 ? 'wish-boost-shake' : ''
                            }`}
                            style={{
                              background:
                                boost.count >= 20
                                  ? 'linear-gradient(135deg, #EC4899 0%, #8B5CF6 50%, #F59E0B 100%)'
                                  : 'linear-gradient(135deg, #8B5CF6 0%, #EC4899 100%)',
                              color: '#fff',
                            }}
                          >
                            <Zap size={13} className={boost.count > 0 ? 'animate-pulse' : ''} />
                            点击为AI大人加速
                            {boost.count > 0 && (
                              <span className="ml-0.5 px-1.5 py-0.5 rounded-full text-[10px] font-mono bg-white/25">
                                ×{boost.count}
                              </span>
                            )}
                          </button>
                        </div>
                        {boostRank && (
                          <span
                            className="text-[11px] font-semibold px-2 py-0.5 rounded-full"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            {boostRank}
                          </span>
                        )}
                      </div>
                    </div>
                  )}

                  {!isWorking && shieldCount > 0 && (
                    <div
                      className="px-3 py-2 rounded-xl text-xs font-semibold select-none pointer-events-none"
                      style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                    >
                      🎉 应援完成！共为 AI 大人注入 {shieldCount} 次灵力，小工具已闪亮登场！
                    </div>
                  )}

                  {w.error && (
                    <div className="px-3 py-2 rounded-xl text-xs space-y-2" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
                      <div>{w.error}</div>
                      {isFail && (
                        <div className="flex flex-wrap items-center gap-2">
                          {livePlugin && (
                            <button
                              type="button"
                              onClick={() => void handleRecoverWish(w)}
                              className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              style={{ backgroundColor: 'var(--success)', color: '#fff' }}
                            >
                              <CheckCircle2 size={13} /> 确认并恢复可用
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void handleRetryWish(w)}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                          >
                            <RotateCw size={12} /> 重试上次任务
                          </button>
                        </div>
                      )}
                    </div>
                  )}

                  <div
                    className={`flex flex-wrap items-center gap-2 pt-1 transition-opacity ${
                      shieldCount > 0 ? 'pointer-events-none opacity-55' : ''
                    }`}
                  >
                    {isWorking && (
                      <button
                        onClick={async () => {
                          await api.cancelWish(w.id)
                          onRefresh()
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                      >
                        <Square size={11} /> 取消任务
                      </button>
                    )}
                    {isFail && !w.error && (
                      <>
                        {livePlugin && (
                          <button
                            type="button"
                            onClick={() => void handleRecoverWish(w)}
                            className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                            style={{ backgroundColor: 'var(--success)', color: '#fff' }}
                          >
                            <CheckCircle2 size={13} /> 确认并恢复可用
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleRetryWish(w)}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                        >
                          <RotateCw size={12} /> 重试上次任务
                        </button>
                      </>
                    )}
                    {canOperateApp && (
                      <>
                        <button
                          onClick={() => onOpenAppById(w.app_id)}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{ backgroundColor: 'var(--success)', color: '#fff' }}
                        >
                          <ExternalLink size={13} /> 打开使用
                        </button>
                        <button
                          onClick={() => {
                            setIterateTarget(w)
                            setIteratePrompt('')
                            setIterateImages([])
                            setIterateEffort(w.effort || effort || 'high')
                            setIterateModel(w.model || model || '')
                          }}
                          className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Pencil size={12} /> 迭代修改
                        </button>
                        <button
                          onClick={() => {
                            setWidgetTarget(w)
                            setWidgetModalDesc(w.widget_desc || '')
                            setWidgetModalEffort(w.effort || effort || 'medium')
                            setWidgetModalModel(w.model || model || '')
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                          title={hasWidget ? '重新设计或移除桌面小组件' : '为此小工具生成手机桌面小组件'}
                        >
                          <LayoutGrid size={12} style={{ color: 'var(--accent)' }} />
                          {hasWidget ? '重做小组件' : '生成小组件'}
                        </button>
                        {w.has_snapshot && (
                          <button
                            onClick={() => openVersionsModal(w)}
                            disabled={versionsBusy}
                            className="px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                            style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
                            title="查看所有迭代快照与更新日志并一键切换"
                          >
                            <History size={12} /> 版本历史
                          </button>
                        )}
                        <button
                          onClick={() => {
                            setCustomTarget(w)
                            setCustomTitle(w.title || '')
                            setCustomAccent(w.accent || '#8B5CF6')
                            setCustomIconStyle(w.icon_style || 'auto')
                            setCustomUpdateIcon(false)
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                          title="快速修改名称、主题色与图标样式（秒生效）"
                        >
                          <Palette size={12} /> 改名/图标
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.downloadFile(api.exportWishZipUrl(w.id), `${w.app_id || w.id}.zip`)
                            } catch (e2) {
                              alert(e2.message)
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          <Download size={12} /> 导出包
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await api.downloadFile(api.exportWishDataUrl(w.id), `${w.app_id || w.id}_data.zip`)
                            } catch (e2) {
                              alert(e2.message)
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          <Database size={12} /> 备份数据
                        </button>
                        <button
                          onClick={async () => {
                            if (!window.confirm(`确定清空「${w.title}」的本地测试数据并恢复初始状态吗？（代码不受影响）`)) return
                            try {
                              await api.resetWishData(w.id)
                              onRefresh()
                            } catch (e2) {
                              alert(e2.message)
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          <RotateCcw size={12} /> 重置数据
                        </button>
                        <button
                          onClick={onGoHome}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                        >
                          去广场
                        </button>
                      </>
                    )}
                    {(canOperateApp || isFail) && (
                      <button
                        onClick={async () => {
                          try {
                            await api.autofixWish(w.id)
                            onRefresh()
                          } catch (e2) {
                            alert(e2.message)
                          }
                        }}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                      >
                        <Wrench size={12} /> AI 修 Bug
                      </button>
                    )}
                    <button
                      onClick={() => void openFullLogModal(w)}
                      className="px-2.5 py-1.5 rounded-xl text-xs inline-flex items-center gap-1 cursor-pointer"
                      style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                      title="查看完整构建日志（不截断）"
                    >
                      <Terminal size={12} /> 完整日志 ({totalLogCount})
                    </button>
                  </div>
                </div>
              )
  }

  return (
    <div className="space-y-5 max-w-3xl">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl md:text-2xl font-bold m-0 flex items-center gap-2">
            <Sparkles size={22} style={{ color: 'var(--accent)' }} /> App 许愿池
          </h1>
          <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
            手机端随时许愿或深度迭代，电脑端自动调用 Antigravity 开发、校验并部署上桌
          </p>
        </div>

        {/* Clean 2-Tab Switcher: 许愿 vs 迭代 */}
        <div
          className="inline-flex rounded-xl p-1 gap-1 shrink-0 self-start sm:self-auto"
          style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}
        >
          <button
            type="button"
            onClick={() => setSubTab('wish')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
            style={{
              backgroundColor: subTab === 'wish' ? 'var(--surface)' : 'transparent',
              color: subTab === 'wish' ? 'var(--accent)' : 'var(--ink-secondary)',
              boxShadow: subTab === 'wish' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            <Sparkles size={13} /> 许愿
          </button>
          <button
            type="button"
            onClick={() => setSubTab('iterate')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer transition"
            style={{
              backgroundColor: subTab === 'iterate' ? 'var(--surface)' : 'transparent',
              color: subTab === 'iterate' ? 'var(--accent)' : 'var(--ink-secondary)',
              boxShadow: subTab === 'iterate' ? '0 1px 4px rgba(0,0,0,0.08)' : 'none',
            }}
          >
            <Pencil size={13} /> 迭代
            <span
              className="px-1.5 py-0.2 rounded-full text-[10px] font-mono"
              style={{
                backgroundColor: subTab === 'iterate' ? 'var(--accent-soft)' : 'var(--border)',
                color: subTab === 'iterate' ? 'var(--accent)' : 'var(--ink-secondary)',
              }}
            >
              {wishes.filter((w) => Boolean(pluginsById[w.app_id]) || ['generating', 'validating', 'deploying'].includes(w.status) || w.status === 'failed').length}
            </span>
          </button>
        </div>
      </div>

      {/* Account Quota Bar (Weekly & 5-Hour Limits from agy usage) */}
      {subTab === 'wish' && agyAvailable && (
        <div className="ui-card px-4 py-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-bold flex items-center gap-1.5">
              <Gauge size={14} style={{ color: 'var(--accent)' }} /> Antigravity 账户额度剩余
              {usage?.updated_at && (
                <span className="text-[10px] font-normal font-mono" style={{ color: 'var(--ink-muted)' }}>
                  ({usage.updated_at})
                </span>
              )}
            </span>
            <button
              type="button"
              disabled={usageLoading}
              onClick={() => void fetchUsage(true)}
              className="px-2 py-0.5 rounded-lg text-[11px] inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
            >
              <RefreshCw size={11} className={usageLoading ? 'animate-spin' : ''} /> 刷新额度
            </button>
          </div>
          {!usage || !usage.available ? (
            <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              {usageLoading ? '正在读取本机 agy 额度...' : (usage?.error || '暂未获取到额度信息')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(usage.groups || []).map((g) => (
                <div
                  key={g.name}
                  className="rounded-xl p-2.5 space-y-1.5"
                  style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}
                >
                  <div className="text-[11px] font-semibold truncate">{g.name.replace(' models', '').replace(' Models', '')}</div>
                  {[
                    { key: 'weekly', label: '周额度', info: g.weekly },
                    { key: 'five_hour', label: '5h 额度', info: g.five_hour },
                  ].map((row) => {
                    if (!row.info) return null
                    const pct = row.info.remaining_pct
                    const color = quotaColor(pct)
                    const resetTxt = formatResetTime(row.info.reset_at)
                    return (
                      <div key={row.key} className="space-y-0.5">
                        <div className="flex items-center justify-between text-[10px]">
                          <span style={{ color: 'var(--ink-secondary)' }}>{row.label}</span>
                          <span className="font-mono font-bold" style={{ color }}>
                            {pct}%{resetTxt ? <span className="font-normal ml-1" style={{ color: 'var(--ink-muted)' }}>· {resetTxt}</span> : null}
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border)' }}>
                          <div className="h-full rounded-full transition-all" style={{ width: `${Math.max(2, pct)}%`, backgroundColor: color }} />
                        </div>
                      </div>
                    )
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Wish Input Form (Only in "许愿" tab) */}
      {subTab === 'wish' && (
      <form onSubmit={handleSubmit} className="ui-card p-4 md:p-5 space-y-3.5">
        {!agyAvailable && (
          <div
            className="px-3 py-2 rounded-xl text-xs flex items-center gap-2"
            style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
          >
            <AlertTriangle size={14} className="shrink-0" />
            <span>未检测到本机 Antigravity CLI（agy.exe），请先在电脑端安装并登录 Antigravity。</span>
          </div>
        )}

        {/* Quick Idea Chips */}
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              快捷灵感（题库 {WISH_IDEAS.length} 个 · 工具与小游戏随机推荐）：
            </span>
            <button
              type="button"
              onClick={() => setRandomIdeas((cur) => pickRandomIdeas(5, cur.map((x) => x.title)))}
              className="px-2 py-0.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer transition hover:opacity-85"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Shuffle size={11} /> 换一批
            </button>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {randomIdeas.map((idea) => (
              <button
                key={idea.title}
                type="button"
                onClick={() => {
                  setTitle(idea.title)
                  setPrompt(idea.prompt)
                  setAccent(idea.accent)
                }}
                className="px-2.5 py-1 rounded-full text-[11px] font-medium cursor-pointer transition hover:opacity-90"
                style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)', border: '1px solid var(--border)' }}
              >
                {idea.tag === '游戏' ? '🎮' : '✨'} {idea.title}
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
              小工具名称（可选，2~5 字最佳）
            </label>
            <input
              className="ui-input w-full"
              placeholder="例如：今天吃什么、喝水打卡"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                思考深度{modelHasEffortSuffix(model) && <span className="ml-1 text-[10px]" style={{ color: 'var(--accent)' }}>（模型已自带档位）</span>}
              </label>
              <select
                className="ui-input w-full py-1.5 px-2 text-xs disabled:opacity-55"
                value={effort}
                disabled={modelHasEffortSuffix(model)}
                onChange={(e) => setEffort(e.target.value)}
              >
                {EFFORT_OPTIONS.map((o) => (
                  <option key={o.id} value={o.id}>{o.label}</option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                图标样式
              </label>
              <select
                className="ui-input w-full py-1.5 px-2 text-xs"
                value={iconStyle}
                onChange={(e) => setIconStyle(e.target.value)}
              >
                {iconStyles.map((s) => (
                  <option key={s.id} value={s.id}>{s.label}</option>
                ))}
              </select>
            </div>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
          <div>
            <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
              图标主题色
            </label>
            <div className="flex items-center gap-2">
              {ACCENT_PRESETS.map((c) => (
                <button
                  key={c.hex}
                  type="button"
                  onClick={() => setAccent(c.hex)}
                  title={c.label}
                  className="w-6 h-6 rounded-full cursor-pointer transition"
                  style={{
                    backgroundColor: c.hex,
                    boxShadow: accent === c.hex ? `0 0 0 2px var(--surface), 0 0 0 4px ${c.hex}` : 'none',
                  }}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
              AI 模型（可选）
            </label>
            <select
              className="ui-input w-full py-1.5 px-2 text-xs"
              value={model}
              onChange={(e) => setModel(e.target.value)}
            >
              <option value="">自动（使用本机默认模型）</option>
              {models.map((m) => (
                <option key={m.id} value={m.id}>{m.label}</option>
              ))}
            </select>
          </div>
        </div>

        {/* Cross-App Reference Chips */}
        {plugins.length > 0 && (
          <div className="space-y-1">
            <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
              引用已有小程序（点击插入引用，支持参考设计或跨应用数据交互）：
            </span>
            <div className="flex flex-wrap gap-1.5">
              {plugins.slice(0, 12).map((p) => (
                <button
                  key={`ref-p-${p.id}`}
                  type="button"
                  onClick={() =>
                    setPrompt((cur) =>
                      `${cur}${cur && !cur.endsWith('\n') && !cur.endsWith(' ') ? ' ' : ''}参考「${p.name}」（ID: ${p.id}）`
                    )
                  }
                  className="px-2 py-0.5 rounded-full text-[11px] cursor-pointer transition hover:opacity-85"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  @{p.short_name || p.name}
                </button>
              ))}
            </div>
          </div>
        )}

        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
            描述你想要的功能（可贴参考链接、@引用其他小程序，AI 会联网检索并下载素材到本地）*
          </label>
          <textarea
            rows={3}
            className="ui-input w-full resize-none leading-relaxed"
            placeholder="例如：做一个极简转盘，点击开始旋转和暂停，随机决定今天吃什么，可以自己增删候选项。"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
        </div>

        {/* Optional Widget Switch */}
        <div
          className="rounded-xl p-3 space-y-2"
          style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}
        >
          <label className="flex items-center justify-between gap-2 cursor-pointer select-none">
            <span className="text-xs font-medium inline-flex items-center gap-1.5">
              <LayoutGrid size={14} style={{ color: 'var(--accent)' }} />
              同时生成手机桌面小组件
              <span className="text-[11px] font-normal" style={{ color: 'var(--ink-muted)' }}>
                （默认关闭，需要时再开，也可上线后随时补生成）
              </span>
            </span>
            <input
              type="checkbox"
              checked={includeWidget}
              onChange={(e) => setIncludeWidget(e.target.checked)}
              className="w-4 h-4 accent-indigo-600 cursor-pointer shrink-0"
            />
          </label>
          {includeWidget && (
            <input
              className="ui-input w-full text-xs"
              placeholder="描述小组件要显示什么数据和快捷按钮（如：显示今日喝水杯数与 +1杯 按钮）"
              value={widgetDesc}
              onChange={(e) => setWidgetDesc(e.target.value)}
            />
          )}
        </div>

        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-2">
            <label
              className="px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
              style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)', border: '1px solid var(--border)' }}
            >
              <ImagePlus size={14} style={{ color: 'var(--accent)' }} />
              {refImages.length > 0 ? `继续添加参考图（${refImages.length}/6）` : '附带参考图 / 草图（支持多选，最多 6 张）'}
              <input
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => {
                  if (e.target.files?.length) readImageFiles(e.target.files, setRefImages)
                  e.target.value = ''
                }}
              />
            </label>
            {refImages.length > 0 && (
              <button
                type="button"
                onClick={() => setRefImages([])}
                className="text-[11px] px-2 py-1 rounded-lg cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              >
                清空图片
              </button>
            )}
          </div>
          {refImages.length > 0 && (
            <div className="flex flex-wrap gap-2">
              {refImages.map((src, idx) => (
                <div
                  key={idx}
                  className="relative w-14 h-14 rounded-xl overflow-hidden shrink-0"
                  style={{ border: '1px solid var(--border)' }}
                >
                  <img src={src} alt={`参考图 ${idx + 1}`} className="w-full h-full object-cover" />
                  <button
                    type="button"
                    onClick={() => setRefImages((prev) => prev.filter((_, i) => i !== idx))}
                    className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X size={10} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {err && (
          <div className="px-3 py-2 rounded-xl text-xs" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
            {err}
          </div>
        )}

        <button
          type="submit"
          disabled={submitting || !agyAvailable}
          className="w-full py-2.5 px-4 rounded-xl text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer shadow-sm disabled:opacity-50"
          style={{ backgroundColor: accent, color: '#fff' }}
        >
          {submitting ? <Loader2 size={16} className="animate-spin" /> : <Send size={15} />}
          开始许愿
        </button>
      </form>
      )}

      {/* Dedicated "迭代" Tab: Clean App Iteration List (no New Wish form clutter) */}
      {subTab === 'iterate' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
              仅展示由许愿池生成的应用（含中断待恢复任务），按最近更新倒序
            </div>
            <div className="flex items-center gap-2">
              <input
                className="ui-input py-1 px-2.5 text-xs w-40"
                placeholder="搜索应用名称..."
                value={iterateSearch}
                onChange={(e) => setIterateSearch(e.target.value)}
              />
              <button
                type="button"
                onClick={onRefresh}
                className="text-xs px-2.5 py-1.5 rounded-lg cursor-pointer"
                style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
              >
                刷新
              </button>
            </div>
          </div>
          {iterateWishes.length === 0 ? (
            <div className="ui-card p-8 text-center text-xs space-y-2" style={{ color: 'var(--ink-muted)' }}>
              <div>还没有可迭代的许愿池应用</div>
              <button
                type="button"
                onClick={() => setSubTab('wish')}
                className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                去许愿第一个 App
              </button>
            </div>
          ) : (
            iterateWishes.map((w) => renderWishCard(w))
          )}
        </div>
      )}

      {/* Wish History & Live Progress (Shown in "许愿" tab, sorted by latest update time desc!) */}
      {subTab === 'wish' && (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-bold m-0">许愿记录（{wishes.length} · 按最近更新排序）</h2>
            {wishes.length > 0 && (
              <div className="inline-flex rounded-lg p-0.5 text-[11px]" style={{ backgroundColor: 'var(--surface-subtle)' }}>
                {[
                  { id: 'all', label: '全部' },
                  { id: 'done', label: '已上线' },
                  { id: 'active', label: '进行中' },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setStatusFilter(f.id)}
                    className="px-2 py-0.5 rounded-md cursor-pointer transition"
                    style={{
                      backgroundColor: statusFilter === f.id ? 'var(--surface)' : 'transparent',
                      color: statusFilter === f.id ? 'var(--ink)' : 'var(--ink-secondary)',
                      fontWeight: statusFilter === f.id ? 600 : 400,
                    }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="flex items-center gap-1.5">
            {wishes.length > 0 && (
              <button
                type="button"
                onClick={() => setHistoryCollapsed((v) => !v)}
                className="text-xs px-2.5 py-1 rounded-lg cursor-pointer inline-flex items-center gap-1"
                style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
              >
                {historyCollapsed ? (
                  <><ChevronDown size={13} /> 展开 ({wishes.length})</>
                ) : (
                  <><ChevronUp size={13} /> 收起</>
                )}
              </button>
            )}
            <button
              onClick={onRefresh}
              className="text-xs px-2.5 py-1 rounded-lg cursor-pointer"
              style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
            >
              刷新
            </button>
          </div>
        </div>

        {historyCollapsed && wishes.length > 0 && (
          <button
            type="button"
            onClick={() => setHistoryCollapsed(false)}
            className="w-full ui-card px-4 py-3 text-xs flex items-center justify-between cursor-pointer"
            style={{ color: 'var(--ink-secondary)' }}
          >
            <span>
              已收起 {wishes.filter((w) => !['generating', 'validating', 'deploying'].includes(w.status)).length} 条历史许愿记录（进行中的任务仍会实时展示）
            </span>
            <span className="font-semibold inline-flex items-center gap-1" style={{ color: 'var(--accent)' }}>
              展开 <ChevronDown size={13} />
            </span>
          </button>
        )}

        {filteredWishes.length === 0 ? (
          <div className="ui-card p-8 text-center text-xs" style={{ color: 'var(--ink-muted)' }}>
            {wishes.length === 0
              ? '还没有许愿记录，点上方快捷灵感或写下你的第一个小工具想法吧！'
              : '当前筛选条件下暂无记录'}
          </div>
        ) : (
          filteredWishes
            .filter((w) => !historyCollapsed || ['generating', 'validating', 'deploying'].includes(w.status))
            .map((w) => renderWishCard(w))
        )}
      </div>
      )}

      {/* Full Untruncated Build Log Modal */}
      {logModal && createPortal(
        <div
          className="fixed inset-0 z-[95] flex items-center justify-center p-3 sm:p-5 bg-black/60 backdrop-blur-xs"
          onClick={() => setLogModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ui-card w-full max-w-4xl h-[84vh] flex flex-col overflow-hidden p-4 space-y-3"
          >
            <div className="flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm sm:text-base font-bold m-0 truncate">
                  完整构建日志 · {logModal.wish.title}
                </h3>
                <p className="text-[11px] m-0 mt-0.5 font-mono" style={{ color: 'var(--ink-muted)' }}>
                  共 {logModal.total} 行{logModal.loading ? ' · 加载中...' : ' · 完整无截断'}
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const text = (logModal.lines || []).join('\n')
                    navigator.clipboard?.writeText(text).catch(() => {})
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-xs inline-flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                >
                  <Copy size={12} /> 复制
                </button>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await api.downloadFile(api.downloadWishLogsUrl(logModal.wish.id), `${logModal.wish.app_id || logModal.wish.id}.log`)
                    } catch (e2) {
                      alert(e2.message)
                    }
                  }}
                  className="px-2.5 py-1.5 rounded-xl text-xs inline-flex items-center gap-1 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <Download size={12} /> 下载 .log
                </button>
                <button type="button" onClick={() => setLogModal(null)} className="p-1.5 rounded-lg cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
                  <X size={18} />
                </button>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <input
                className="ui-input flex-1 py-1.5 text-xs"
                placeholder="输入关键词筛选日志..."
                value={logModal.filter}
                onChange={(e) => setLogModal((cur) => (cur ? { ...cur, filter: e.target.value } : cur))}
              />
              <button
                type="button"
                onClick={() => { if (logBodyRef.current) logBodyRef.current.scrollTop = 0 }}
                className="px-2.5 py-1.5 rounded-xl text-xs cursor-pointer"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                顶部
              </button>
              <button
                type="button"
                onClick={() => { if (logBodyRef.current) logBodyRef.current.scrollTop = logBodyRef.current.scrollHeight }}
                className="px-2.5 py-1.5 rounded-xl text-xs cursor-pointer"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                底部
              </button>
            </div>

            <div
              ref={logBodyRef}
              className="flex-1 min-h-0 overflow-auto rounded-xl p-3 font-mono text-[11px] leading-relaxed bg-[#11131A] text-[#D8DEE9]"
            >
              {(() => {
                const q = (logModal.filter || '').trim().toLowerCase()
                const rows = q
                  ? (logModal.lines || []).filter((ln) => ln.toLowerCase().includes(q))
                  : (logModal.lines || [])
                if (rows.length === 0) {
                  return <div className="text-slate-400">暂无匹配日志</div>
                }
                return rows.map((line, idx) => (
                  <div key={idx} className="whitespace-pre-wrap break-all">
                    <span className="text-slate-500 select-none mr-2">{idx + 1}</span>
                    {line}
                  </div>
                ))
              })()}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Multi-Version History Modal with AI Changelogs */}
      {versionsModal && createPortal(
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !versionsBusy && setVersionsModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ui-card w-full max-w-lg max-h-[84vh] overflow-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold m-0">版本历史与更新日志 · {versionsModal.wish.title}</h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  当前运行版本：v{versionsModal.current_version}（切换前自动保存当前快照）
                </p>
              </div>
              <button type="button" onClick={() => setVersionsModal(null)} className="p-1 rounded-lg cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
                <X size={18} />
              </button>
            </div>
            <div className="space-y-2.5">
              {versionsModal.versions.length === 0 ? (
                <div className="text-xs text-center py-6" style={{ color: 'var(--ink-muted)' }}>暂无历史快照</div>
              ) : (
                versionsModal.versions.map((v) => (
                  <div key={v.version} className="ui-subtle rounded-xl p-3 space-y-2">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="font-mono font-bold text-xs">v{v.version}</span>
                          {v.is_current && (
                            <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}>
                              当前运行
                            </span>
                          )}
                          {v.saved_at && (
                            <span className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>{v.saved_at}</span>
                          )}
                        </div>
                        {v.note && (
                          <div className="text-[11px] mt-1" style={{ color: 'var(--ink-secondary)' }}>
                            <span className="font-semibold">指令：</span>{v.note}
                          </div>
                        )}
                      </div>
                      <button
                        type="button"
                        disabled={versionsBusy || v.is_current}
                        onClick={async () => {
                          if (!window.confirm(`确定将「${versionsModal.wish.title}」切换到 v${v.version} 并重启吗？`)) return
                          setVersionsBusy(true)
                          try {
                            await api.rollbackWish(versionsModal.wish.id, v.version)
                            setVersionsModal(null)
                            onRefresh()
                          } catch (e2) {
                            alert(e2.message)
                          } finally {
                            setVersionsBusy(false)
                          }
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer disabled:opacity-45"
                        style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                      >
                        {v.is_current ? '使用中' : '切回此版'}
                      </button>
                    </div>
                    {v.changelog && (
                      <div
                        className="rounded-lg px-2.5 py-1.5 text-[11px] whitespace-pre-line leading-relaxed"
                        style={{ backgroundColor: 'var(--success-soft)', color: 'var(--ink)' }}
                      >
                        <div className="font-semibold text-[10px] mb-0.5" style={{ color: 'var(--success)' }}>AI 更新日志</div>
                        {v.changelog}
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Quick Rename, Color & Smart Icon Style Modal */}
      {customTarget && createPortal(
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !customBusy && setCustomTarget(null)}
        >
          <form
            onSubmit={handleCustomizeSubmit}
            onClick={(e) => e.stopPropagation()}
            className="ui-card w-full max-w-sm p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold m-0">修改名称与智能图标</h3>
              <button type="button" onClick={() => setCustomTarget(null)} className="p-1 rounded-lg cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
                <X size={18} />
              </button>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                显示名称
              </label>
              <input
                className="ui-input w-full"
                value={customTitle}
                onChange={(e) => setCustomTitle(e.target.value)}
              />
            </div>

            <div
              className="rounded-xl p-3 space-y-2.5"
              style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}
            >
              <label className="flex items-start justify-between gap-2 cursor-pointer select-none">
                <div className="min-w-0">
                  <div className="text-xs font-semibold">同时重新生成并覆盖当前图标</div>
                  <div className="text-[11px] mt-0.5 leading-snug" style={{ color: customUpdateIcon ? 'var(--warn)' : 'var(--ink-muted)' }}>
                    {customUpdateIcon
                      ? '将使用下方内置样式重绘图标（原图会自动备份为 .png.bak）'
                      : '默认关闭：仅修改名称，保留程序原有专属图标'}
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={customUpdateIcon}
                  onChange={(e) => setCustomUpdateIcon(e.target.checked)}
                  className="w-4 h-4 mt-0.5 accent-indigo-600 cursor-pointer shrink-0"
                />
              </label>

              <div className={`space-y-3 pt-1 transition-opacity ${customUpdateIcon ? 'opacity-100' : 'opacity-55'}`}>
                <div>
                  <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                    图标样式（秒生效，不耗 AI 额度）
                  </label>
                  <select
                    className="ui-input w-full py-2 text-xs"
                    value={customIconStyle}
                    onChange={(e) => {
                      setCustomIconStyle(e.target.value)
                      setCustomUpdateIcon(true)
                    }}
                  >
                    {iconStyles.map((s) => (
                      <option key={s.id} value={s.id}>{s.label}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium mb-2" style={{ color: 'var(--ink-secondary)' }}>
                    图标主题色
                  </label>
                  <div className="flex items-center gap-2.5">
                    {ACCENT_PRESETS.map((c) => (
                      <button
                        key={c.hex}
                        type="button"
                        onClick={() => {
                          setCustomAccent(c.hex)
                          setCustomUpdateIcon(true)
                        }}
                        title={c.label}
                        className="w-7 h-7 rounded-full cursor-pointer transition"
                        style={{
                          backgroundColor: c.hex,
                          boxShadow: customAccent === c.hex ? `0 0 0 2px var(--surface), 0 0 0 4px ${c.hex}` : 'none',
                        }}
                      />
                    ))}
                  </div>
                </div>
              </div>
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={customBusy}
                onClick={() => setCustomTarget(null)}
                className="px-4 py-2 rounded-xl text-xs cursor-pointer"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                取消
              </button>
              <button
                type="submit"
                disabled={customBusy || !customTitle.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: customUpdateIcon ? customAccent : 'var(--accent)', color: '#fff' }}
              >
                {customBusy ? '保存中...' : (customUpdateIcon ? '保存并重绘图标' : '保存名称')}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Widget Generation / Redesign Modal */}
      {widgetTarget && createPortal(
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !widgetBusy && setWidgetTarget(null)}
        >
          <form
            onSubmit={handleWidgetSubmit}
            onClick={(e) => e.stopPropagation()}
            className="ui-card w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold m-0">桌面小组件 · {widgetTarget.title}</h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  单独新增或重新设计该工具的手机桌面小组件，不影响主应用
                </p>
              </div>
              <button type="button" onClick={() => setWidgetTarget(null)} className="p-1 rounded-lg cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
                <X size={18} />
              </button>
            </div>

            <div>
              <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                小组件要显示什么内容 / 快捷按钮？（留空则由 AI 按核心功能设计）
              </label>
              <textarea
                rows={3}
                className="ui-input w-full resize-none"
                placeholder="例如：显示今日完成数和进度条，带一个「+1」快捷按钮..."
                value={widgetModalDesc}
                onChange={(e) => setWidgetModalDesc(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                  思考深度{modelHasEffortSuffix(widgetModalModel) && <span className="ml-1 text-[10px]" style={{ color: 'var(--accent)' }}>（自带档位）</span>}
                </label>
                <select className="ui-input w-full py-1.5 px-2 text-xs disabled:opacity-55" value={widgetModalEffort} disabled={modelHasEffortSuffix(widgetModalModel)} onChange={(e) => setWidgetModalEffort(e.target.value)}>
                  {EFFORT_OPTIONS.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>AI 模型</label>
                <select className="ui-input w-full py-1.5 px-2 text-xs" value={widgetModalModel} onChange={(e) => setWidgetModalModel(e.target.value)}>
                  <option value="">自动（默认）</option>
                  {models.map((m) => <option key={m.id} value={m.id}>{m.label}</option>)}
                </select>
              </div>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1">
              {pluginsById[widgetTarget.app_id]?.widget ? (
                <button
                  type="button"
                  disabled={widgetBusy}
                  onClick={async () => {
                    if (!window.confirm(`确定移除「${widgetTarget.title}」的桌面小组件吗？`)) return
                    setWidgetBusy(true)
                    try {
                      await api.removeWishWidget(widgetTarget.id)
                      setWidgetTarget(null)
                      onRefresh()
                    } catch (e2) {
                      alert(e2.message)
                    } finally {
                      setWidgetBusy(false)
                    }
                  }}
                  className="px-3 py-2 rounded-xl text-xs font-medium cursor-pointer"
                  style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                >
                  移除小组件
                </button>
              ) : <span />}

              <div className="flex items-center gap-2">
                <button type="button" disabled={widgetBusy} onClick={() => setWidgetTarget(null)} className="px-4 py-2 rounded-xl text-xs cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)' }}>
                  取消
                </button>
                <button
                  type="submit"
                  disabled={widgetBusy}
                  className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                >
                  {widgetBusy ? <Loader2 size={14} className="animate-spin" /> : <LayoutGrid size={14} />}
                  开始生成小组件
                </button>
              </div>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Incremental Iteration Modal (NOW WITH EFFORT + MODEL SELECTORS!) */}
      {iterateTarget && createPortal(
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !iterateBusy && setIterateTarget(null)}
        >
          <form
            onSubmit={handleIterateSubmit}
            onClick={(e) => e.stopPropagation()}
            className="ui-card w-full max-w-md p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold m-0">迭代优化「{iterateTarget.title}」</h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  可自选思考深度与模型；复杂 3D/复刻任务建议选 <b>xhigh / max</b>
                </p>
              </div>
              <button type="button" onClick={() => setIterateTarget(null)} className="p-1 rounded-lg cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                  思考深度{modelHasEffortSuffix(iterateModel) && <span className="ml-1 text-[10px]" style={{ color: 'var(--accent)' }}>（自带档位）</span>}
                </label>
                <select
                  className="ui-input w-full py-1.5 px-2 text-xs disabled:opacity-55"
                  value={iterateEffort}
                  disabled={modelHasEffortSuffix(iterateModel)}
                  onChange={(e) => setIterateEffort(e.target.value)}
                >
                  {EFFORT_OPTIONS.map((o) => (
                    <option key={o.id} value={o.id}>{o.label}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
                  AI 模型
                </label>
                <select
                  className="ui-input w-full py-1.5 px-2 text-xs"
                  value={iterateModel}
                  onChange={(e) => setIterateModel(e.target.value)}
                >
                  <option value="">自动（默认）</option>
                  {models.map((m) => (
                    <option key={m.id} value={m.id}>{m.label}</option>
                  ))}
                </select>
              </div>
            </div>

            {/* Cross-App Reference Chips in Iterate Modal */}
            {plugins.filter((p) => p.id !== iterateTarget.app_id).length > 0 && (
              <div className="flex flex-wrap items-center gap-1">
                <span className="text-[10px] mr-0.5" style={{ color: 'var(--ink-muted)' }}>引用其他应用:</span>
                {plugins
                  .filter((p) => p.id !== iterateTarget.app_id)
                  .slice(0, 8)
                  .map((p) => (
                    <button
                      key={`it-ref-${p.id}`}
                      type="button"
                      onClick={() =>
                        setIteratePrompt((cur) =>
                          `${cur}${cur && !cur.endsWith('\n') && !cur.endsWith(' ') ? ' ' : ''}参考「${p.name}」（ID: ${p.id}）`
                        )
                      }
                      className="px-2 py-0.5 rounded-full text-[10px] cursor-pointer"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                    >
                      @{p.short_name || p.name}
                    </button>
                  ))}
              </div>
            )}

            <textarea
              rows={4}
              className="ui-input w-full resize-none"
              placeholder="描述你想怎么改（可附参考链接、@引用其他小程序或多张截图）..."
              value={iteratePrompt}
              onChange={(e) => setIteratePrompt(e.target.value)}
            />
            <div className="space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <label
                  className="px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                  style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)', border: '1px solid var(--border)' }}
                >
                  <ImagePlus size={14} style={{ color: 'var(--accent)' }} />
                  {iterateImages.length > 0 ? `继续添加截图（${iterateImages.length}/6）` : '附带截图 / 草图（支持多选，最多 6 张）'}
                  <input
                    type="file"
                    accept="image/*"
                    multiple
                    className="hidden"
                    onChange={(e) => {
                      if (e.target.files?.length) readImageFiles(e.target.files, setIterateImages)
                      e.target.value = ''
                    }}
                  />
                </label>
                {iterateImages.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setIterateImages([])}
                    className="text-[11px] px-2 py-1 rounded-lg cursor-pointer"
                    style={{ color: 'var(--ink-muted)' }}
                  >
                    清空
                  </button>
                )}
              </div>
              {iterateImages.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {iterateImages.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative w-12 h-12 rounded-lg overflow-hidden shrink-0"
                      style={{ border: '1px solid var(--border)' }}
                    >
                      <img src={src} alt={`截图 ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() => setIterateImages((prev) => prev.filter((_, i) => i !== idx))}
                        className="absolute top-0.5 right-0.5 w-4 h-4 rounded-full bg-black/65 text-white flex items-center justify-center cursor-pointer"
                      >
                        <X size={10} />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                disabled={iterateBusy}
                onClick={() => setIterateTarget(null)}
                className="px-4 py-2 rounded-xl text-xs cursor-pointer"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                取消
              </button>
              <button
                type="submit"
                disabled={iterateBusy || !iteratePrompt.trim()}
                className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
              >
                {iterateBusy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                开始 AI 迭代并自动重启
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}
    </div>
  )
}
