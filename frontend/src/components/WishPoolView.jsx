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
}) {
  const [title, setTitle] = useState('')
  const [prompt, setPrompt] = useState('')
  const [refImage, setRefImage] = useState('')
  const [accent, setAccent] = useState('#8B5CF6')
  const [effort, setEffort] = useState('low')
  const [submitting, setSubmitting] = useState(false)
  const [err, setErr] = useState('')
  const [historyCollapsed, setHistoryCollapsed] = useState(false)
  const [expandedLogs, setExpandedLogs] = useState({})
  const [expandedPrompts, setExpandedPrompts] = useState({})
  const [iterateTarget, setIterateTarget] = useState(null)
  const [iteratePrompt, setIteratePrompt] = useState('')
  const [iterateImage, setIterateImage] = useState('')
  const [iterateBusy, setIterateBusy] = useState(false)
  const [customTarget, setCustomTarget] = useState(null)
  const [customTitle, setCustomTitle] = useState('')
  const [customAccent, setCustomAccent] = useState('#8B5CF6')
  const [customBusy, setCustomBusy] = useState(false)
  const [versionsModal, setVersionsModal] = useState(null) // { wish, current_version, versions }
  const [versionsBusy, setVersionsBusy] = useState(false)
  const [statusFilter, setStatusFilter] = useState('all') // all | done | active
  const [nowSec, setNowSec] = useState(() => Math.floor(Date.now() / 1000))
  const [randomIdeas, setRandomIdeas] = useState(() => pickRandomIdeas(5))
  const [boostMap, setBoostMap] = useState({}) // { [wishId]: { count, pops: [{id, text, left, color}], shakeKey } }
  const [boostShieldMap, setBoostShieldMap] = useState({}) // { [wishId]: count } brief non-clickable celebration shield to prevent mis-taps!
  const lastBoostAtRef = useRef({})
  const prevWorkingRef = useRef({})

  // Detect when an actively boosted wish finishes -> arm a 2.2s non-clickable anti-mistap shield!
  useEffect(() => {
    const prev = prevWorkingRef.current
    const next = {}
    for (const w of wishes) {
      const working = ['generating', 'validating', 'deploying'].includes(w.status)
      next[w.id] = working
      if (prev[w.id] && !working) {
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
  }, [wishes, boostMap])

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
      const nextCount = cur.count + 1
      return {
        ...prev,
        [wishId]: {
          count: nextCount,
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

  const readImageFile = (file, setter) => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      setErr('请选择图片文件（PNG / JPG / WebP）')
      return
    }
    if (file.size > 10 * 1024 * 1024) {
      setErr('参考图请控制在 10MB 以内')
      return
    }
    const reader = new FileReader()
    reader.onload = () => setter(String(reader.result || ''))
    reader.readAsDataURL(file)
  }

  useEffect(() => {
    const hasWorking = wishes.some((w) => ['generating', 'validating', 'deploying'].includes(w.status))
    if (!hasWorking) return
    const t = setInterval(() => setNowSec(Math.floor(Date.now() / 1000)), 1000)
    const handleCustomizeSubmit = async (e) => {
    e.preventDefault()
    if (!customTarget || !customTitle.trim()) return
    setCustomBusy(true)
    try {
      await api.customizeWish(customTarget.id, { title: customTitle.trim(), accent: customAccent })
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

  const filteredWishes = wishes.filter((w) => {
    if (statusFilter === 'done') return w.status === 'done'
    if (statusFilter === 'active') return ['generating', 'validating', 'deploying'].includes(w.status)
    return true
  })

  return () => clearInterval(t)
  }, [wishes])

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
        effort,
        image_data_url: refImage,
      })
      setTitle('')
      setPrompt('')
      setRefImage('')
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
        effort,
        image_data_url: iterateImage,
      })
      setIterateTarget(null)
      setIteratePrompt('')
      setIterateImage('')
      onRefresh()
    } catch (e2) {
      alert(e2.message)
    } finally {
      setIterateBusy(false)
    }
  }

  const handleCustomizeSubmit = async (e) => {
    e.preventDefault()
    if (!customTarget || !customTitle.trim()) return
    setCustomBusy(true)
    try {
      await api.customizeWish(customTarget.id, { title: customTitle.trim(), accent: customAccent })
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

  const filteredWishes = wishes.filter((w) => {
    if (statusFilter === 'done') return w.status === 'done'
    if (statusFilter === 'active') return ['generating', 'validating', 'deploying'].includes(w.status)
    return true
  })

  return (
    <div className="space-y-5 max-w-3xl">
      <div>
        <h1 className="text-xl md:text-2xl font-bold m-0 flex items-center gap-2">
          <Sparkles size={22} style={{ color: 'var(--accent)' }} /> App 许愿池
        </h1>
        <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
          手机端随时许愿或继续迭代优化，电脑端自动调用 Antigravity 开发、校验并部署上桌
        </p>
      </div>

      {/* Wish Input Form */}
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

        {/* Quick Idea Chips (random 5 from 100-idea pool) */}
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

          <div className="flex items-end justify-between gap-2">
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
                思考档位
              </label>
              <select
                className="ui-input py-1.5 px-2 text-xs"
                value={effort}
                onChange={(e) => setEffort(e.target.value)}
              >
                <option value="low">快速（推荐）</option>
                <option value="medium">均衡</option>
                <option value="high">深度</option>
              </select>
            </div>
          </div>
        </div>

        <div>
          <label className="block text-xs font-medium mb-1" style={{ color: 'var(--ink-secondary)' }}>
            描述你想要的功能（手机端优先）*
          </label>
          <textarea
            rows={3}
            className="ui-input w-full resize-none leading-relaxed"
            placeholder="例如：做一个极简转盘，点击开始旋转和暂停，随机决定今天吃什么，可以自己增删候选项。"
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <label
            className="px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)', border: '1px solid var(--border)' }}
          >
            <ImagePlus size={14} style={{ color: 'var(--accent)' }} />
            {refImage ? '更换参考图 / 草图' : '附带参考图 / 手绘草图（可选）'}
            <input
              type="file"
              accept="image/*"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0]
                if (f) readImageFile(f, setRefImage)
                e.target.value = ''
              }}
            />
          </label>
          {refImage && (
            <div className="inline-flex items-center gap-2 px-2 py-1 rounded-xl" style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}>
              <img src={refImage} alt="参考图预览" className="w-8 h-8 object-cover rounded-lg" />
              <span className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>已附带参考图</span>
              <button
                type="button"
                onClick={() => setRefImage('')}
                className="p-0.5 rounded cursor-pointer"
                style={{ color: 'var(--ink-muted)' }}
              >
                <X size={13} />
              </button>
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

      {/* Wish History & Live Progress */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2 flex-wrap">
            <h2 className="text-sm font-bold m-0">许愿记录（{wishes.length}）</h2>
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
            .map((w) => {
            const isWorking = ['generating', 'validating', 'deploying'].includes(w.status)
            const isDone = w.status === 'done'
            const isFail = w.status === 'failed'
            const livePlugin = pluginsById[w.app_id]
            const isDeleted = isDone && !livePlugin
            const isOfflineWarning = isDone && livePlugin && !livePlugin.status?.running
            const showLogs = !!expandedLogs[w.id]
            const stepNum = STEP_INDEX[w.status] || 0
            const elapsed = isWorking && w.started_ts ? Math.max(1, nowSec - Math.floor(w.started_ts)) : 0
            const boost = boostMap[w.id] || { count: 0, pops: [], shakeKey: 0 }
            const boostRank = getBoostRank(boost.count)
            const shieldCount = boostShieldMap[w.id] || 0

            return (
              <div key={w.id} className="ui-card p-4 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className="w-2.5 h-2.5 rounded-full shrink-0"
                        style={{ backgroundColor: isDeleted ? 'var(--ink-muted)' : (w.accent || '#8B5CF6') }}
                      />
                      <span className={`font-bold text-sm ${isDeleted ? 'line-through opacity-60' : ''}`}>
                        {w.title}
                      </span>
                      {w.version > 1 && (
                        <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-500/15 text-indigo-500">
                          v{w.version}
                        </span>
                      )}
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
                      {isOfflineWarning && (
                        <span
                          className="px-2 py-0.5 rounded-full text-[11px] font-medium inline-flex items-center gap-1"
                          style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
                        >
                          <AlertTriangle size={11} /> 服务未运行
                        </span>
                      )}
                    </div>
                    {(() => {
                      const text = w.prompt || ''
                      const isLong = text.length > 140 || text.split('\n').length > 3
                      const isExpanded = Boolean(expandedPrompts[w.id])
                      return (
                        <div className="mt-1">
                          <p
                            className={`text-xs m-0 whitespace-pre-line ${isLong && !isExpanded ? 'line-clamp-3' : ''}`}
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
                              {isExpanded ? '收起描述' : '展开完整描述'}
                            </button>
                          )}
                        </div>
                      )
                    })()}
                  </div>

                  <button
                    onClick={async () => {
                      const msg = isDone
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

                {/* 4-Step Visual Progress Bar + Fun Anime Boost Button while running */}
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

                    {/* Dedicated isolated Anime Boost Toy Button (separate row from action buttons!) */}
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

                {/* Brief non-clickable celebration banner right after finish so frantic tapping never mis-clicks other buttons! */}
                {!isWorking && shieldCount > 0 && (
                  <div
                    className="px-3 py-2 rounded-xl text-xs font-semibold select-none pointer-events-none"
                    style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                  >
                    🎉 应援完成！共为 AI 大人注入 {shieldCount} 次灵力，小工具已闪亮登场！
                  </div>
                )}

                {w.error && (
                  <div className="px-3 py-2 rounded-xl text-xs" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
                    {w.error}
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
                  {isDone && !isDeleted && (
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
                          setIterateImage('')
                        }}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        <Pencil size={12} /> 迭代修改
                      </button>
                      {w.has_snapshot && (
                        <button
                          onClick={() => openVersionsModal(w)}
                          disabled={versionsBusy}
                          className="px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
                          title="查看所有迭代快照版本并一键切换"
                        >
                          <History size={12} /> 版本历史
                        </button>
                      )}
                      <button
                        onClick={() => {
                          setCustomTarget(w)
                          setCustomTitle(w.title || '')
                          setCustomAccent(w.accent || '#8B5CF6')
                        }}
                        className="px-2.5 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        title="快速修改显示名称与图标主题色（秒生效）"
                      >
                        <Palette size={12} /> 改名/换色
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
                        title="导出为 ZIP 分享/归档包"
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
                        title="仅导出该小工具产生的本地 data/ 数据"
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
                        title="清空 data/ 数据并重启恢复初始状态"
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
                  {((isDone && !isDeleted) || isFail) && (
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
                      title="自动带上运行日志交给 Antigravity 诊断修复"
                    >
                      <Wrench size={12} /> AI 修 Bug
                    </button>
                  )}
                  <button
                    onClick={() => setExpandedLogs((m) => ({ ...m, [w.id]: !m[w.id] }))}
                    className="px-2.5 py-1.5 rounded-xl text-xs inline-flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                  >
                    <Terminal size={12} /> {showLogs ? '收起日志' : `构建日志 (${(w.logs || []).length})`}
                  </button>
                </div>

                {showLogs && (
                  <div className="rounded-xl p-3 font-mono text-[11px] leading-relaxed bg-[#11131A] text-[#D8DEE9] max-h-56 overflow-auto">
                    {(w.logs || []).length === 0 ? (
                      <div className="text-slate-400">等待日志输出...</div>
                    ) : (
                      (w.logs || []).map((line, idx) => (
                        <div key={idx} className="whitespace-pre-wrap break-all">
                          {line}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            )
          })
        )}
      </div>

      {/* Multi-Version History Modal (Portaled to body so backdrop-filter ancestors never break viewport centering) */}
      {versionsModal && createPortal(
        <div
          className="fixed inset-0 z-[90] flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
          onClick={() => !versionsBusy && setVersionsModal(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="ui-card w-full max-w-md max-h-[82vh] overflow-auto p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold m-0">版本历史 · {versionsModal.wish.title}</h3>
                <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                  当前运行版本：v{versionsModal.current_version}（切换前会自动保存当前版本快照，随时可切回）
                </p>
              </div>
              <button type="button" onClick={() => setVersionsModal(null)} className="p-1 rounded-lg cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
                <X size={18} />
              </button>
            </div>
            <div className="space-y-2">
              {versionsModal.versions.length === 0 ? (
                <div className="text-xs text-center py-6" style={{ color: 'var(--ink-muted)' }}>暂无历史快照</div>
              ) : (
                versionsModal.versions.map((v) => (
                  <div key={v.version} className="ui-subtle rounded-xl p-3 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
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
                        <div className="text-xs mt-1 line-clamp-2" style={{ color: 'var(--ink-secondary)' }}>{v.note}</div>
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
                ))
              )}
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Quick Rename & Recolor Modal */}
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
              <h3 className="text-base font-bold m-0">修改外观与名称</h3>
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
            <div>
              <label className="block text-xs font-medium mb-2" style={{ color: 'var(--ink-secondary)' }}>
                图标主题色
              </label>
              <div className="flex items-center gap-2.5">
                {ACCENT_PRESETS.map((c) => (
                  <button
                    key={c.hex}
                    type="button"
                    onClick={() => setCustomAccent(c.hex)}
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
                style={{ backgroundColor: customAccent, color: '#fff' }}
              >
                {customBusy ? '保存中...' : '保存并刷新图标'}
              </button>
            </div>
          </form>
        </div>,
        document.body
      )}

      {/* Incremental Iteration Modal */}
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
                  将在原目录增量修改并自动重启服务，保留已有数据与端口
                </p>
              </div>
              <button type="button" onClick={() => setIterateTarget(null)} className="p-1 rounded-lg cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
                <X size={18} />
              </button>
            </div>
            <textarea
              rows={4}
              className="ui-input w-full resize-none"
              placeholder="描述你想怎么改，例如：增加一个「自定义添加菜品」输入框、把转盘按钮放大一点、增加历史抽取记录..."
              value={iteratePrompt}
              onChange={(e) => setIteratePrompt(e.target.value)}
            />
            <div className="flex flex-wrap items-center gap-2">
              <label
                className="px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)', border: '1px solid var(--border)' }}
              >
                <ImagePlus size={14} style={{ color: 'var(--accent)' }} />
                {iterateImage ? '更换修改截图' : '附带截图 / 草图（可选）'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (f) readImageFile(f, setIterateImage)
                    e.target.value = ''
                  }}
                />
              </label>
              {iterateImage && (
                <div className="inline-flex items-center gap-2 px-2 py-1 rounded-xl" style={{ backgroundColor: 'var(--surface-subtle)' }}>
                  <img src={iterateImage} alt="修改截图" className="w-8 h-8 object-cover rounded-lg" />
                  <button type="button" onClick={() => setIterateImage('')} className="p-0.5 cursor-pointer" style={{ color: 'var(--ink-muted)' }}>
                    <X size={13} />
                  </button>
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
