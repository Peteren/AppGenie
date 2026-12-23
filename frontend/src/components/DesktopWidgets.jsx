import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  Clock,
  Droplets,
  Music,
  Play,
  Pause,
  Shuffle,
  SkipBack,
  SkipForward,
  Plus,
  RotateCcw,
  X,
  ExternalLink,
  Power,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  LayoutGrid,
  Maximize2,
} from 'lucide-react'
import { api } from '../api'
import { widgetMusic } from '../widgetMusicStore'

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

export const WIDGET_SIZES = [
  { id: '1x2', label: '1×2', cols: 2, rows: 1, spanClass: 'col-span-2 row-span-1' },
  { id: '1x4', label: '1×4', cols: 4, rows: 1, spanClass: 'col-span-4 row-span-1' },
  { id: '2x2', label: '2×2', cols: 2, rows: 2, spanClass: 'col-span-2 row-span-2' },
  { id: '2x4', label: '2×4', cols: 4, rows: 2, spanClass: 'col-span-4 row-span-2' },
]

export function getWidgetSpanClass(size) {
  return (WIDGET_SIZES.find((s) => s.id === size) || WIDGET_SIZES[1]).spanClass
}

export function getNextWidgetSize(curSize) {
  const idx = WIDGET_SIZES.findIndex((s) => s.id === curSize)
  return WIDGET_SIZES[(idx + 1) % WIDGET_SIZES.length].id
}

/**
 * 1. System Default Widget: Desktop Clock & Service Overview (supports 1x2, 1x4, 2x2, 2x4)
 */
function SystemClockWidget({ plugins, size = '1x4', hasWallpaper }) {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 1000)
    return () => clearInterval(t)
  }, [])

  const hh = String(now.getHours()).padStart(2, '0')
  const mm = String(now.getMinutes()).padStart(2, '0')
  const ss = String(now.getSeconds()).padStart(2, '0')
  const dateStr = `${now.getMonth() + 1}月${now.getDate()}日 · ${WEEKDAYS[now.getDay()]}`
  const running = plugins.filter((p) => p.status?.running).length
  const total = plugins.filter((p) => p.enabled).length
  const mutedColor = hasWallpaper ? 'rgba(255,255,255,0.78)' : 'var(--ink-secondary)'

  if (size === '1x2') {
    return (
      <div className="h-full flex flex-col justify-center">
        <div className="text-2xl font-extrabold font-mono leading-none tracking-tight">{hh}:{mm}</div>
        <div className="text-[11px] mt-1 truncate" style={{ color: mutedColor }}>{dateStr}</div>
      </div>
    )
  }

  if (size === '2x2') {
    return (
      <div className="h-full flex flex-col justify-between">
        <div>
          <div className="text-[11px] font-medium" style={{ color: mutedColor }}>{dateStr}</div>
          <div className="text-4xl font-extrabold font-mono tracking-tight leading-none mt-2">{hh}:{mm}</div>
        </div>
        <div className="flex items-center justify-between gap-1">
          <span
            className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold"
            style={{
              backgroundColor: running > 0 ? 'var(--success-soft)' : 'var(--surface-subtle)',
              color: running > 0 ? 'var(--success)' : 'var(--ink-secondary)',
            }}
          >
            <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: running > 0 ? 'var(--success)' : 'var(--ink-muted)' }} />
            {running}/{total} 在线
          </span>
        </div>
      </div>
    )
  }

  if (size === '2x4') {
    return (
      <div className="h-full flex flex-col justify-between">
        <div className="flex items-start justify-between gap-2">
          <div>
            <div className="text-xs font-medium" style={{ color: mutedColor }}>{dateStr}</div>
            <div className="flex items-baseline gap-1.5 mt-1.5">
              <span className="text-5xl font-extrabold font-mono tracking-tight leading-none">{hh}:{mm}</span>
              <span className="text-lg font-mono opacity-65">{ss}</span>
            </div>
          </div>
          <div
            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold shrink-0"
            style={{
              backgroundColor: running > 0 ? 'var(--success-soft)' : 'var(--surface-subtle)',
              color: running > 0 ? 'var(--success)' : 'var(--ink-secondary)',
            }}
          >
            <span className="w-2 h-2 rounded-full" style={{ backgroundColor: running > 0 ? 'var(--success)' : 'var(--ink-muted)' }} />
            {running} / {total} 服务在线
          </div>
        </div>
        <div className="text-[11px]" style={{ color: mutedColor }}>
          我的工具箱 · 系统默认时钟小组件
        </div>
      </div>
    )
  }

  // Default 1x4
  return (
    <div className="flex items-center justify-between gap-3 h-full">
      <div className="flex items-baseline gap-2.5 min-w-0">
        <div className="text-2xl font-extrabold tracking-tight font-mono leading-none">
          {hh}:{mm}
        </div>
        <div className="text-xs truncate" style={{ color: mutedColor }}>
          {dateStr}
        </div>
      </div>
      <div
        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-semibold shrink-0"
        style={{
          backgroundColor: running > 0 ? 'var(--success-soft)' : 'var(--surface-subtle)',
          color: running > 0 ? 'var(--success)' : 'var(--ink-secondary)',
        }}
      >
        <span className="w-1.5 h-1.5 rounded-full" style={{ backgroundColor: running > 0 ? 'var(--success)' : 'var(--ink-muted)' }} />
        {running}/{total} 在线
      </div>
    </div>
  )
}

/**
 * 2. App Widget (Water / Check-in Wish App): supports 1x2, 1x4, 2x2, 2x4
 */
function WaterAppWidget({ widget, plugin, size = '1x4', onOpenPlugin, onStartPlugin, hasWallpaper }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const running = !!plugin?.status?.running
  const mutedColor = hasWallpaper ? 'rgba(255,255,255,0.78)' : 'var(--ink-secondary)'

  const fetchWater = useCallback(async () => {
    if (!plugin || !running) return
    setErr('')
    try {
      let res = await fetch(api.pluginApiUrl(plugin.id, 'api/summary'))
      if (res.ok) {
        const json = await res.json()
        const today = json.today || {}
        setData({
          cups: Number(today.cups ?? 0),
          goal: Number(today.goal ?? json.settings?.daily_goal ?? 8),
          ml: Number(today.ml ?? 0),
          streak: Number(json.stats?.streak_days ?? 0),
        })
        return
      }
      res = await fetch(api.pluginApiUrl(plugin.id, 'api/state'))
      if (res.ok) {
        const json = await res.json()
        setData({
          cups: Number(json.today_cups ?? json.cups ?? json.count ?? 0),
          goal: Number(json.daily_goal ?? json.goal ?? 8),
          ml: Number(json.today_ml ?? 0),
          streak: Number(json.streak ?? 0),
        })
        return
      }
      setErr('暂未识别接口')
    } catch {
      setErr('读取失败')
    }
  }, [plugin, running])

  useEffect(() => {
    fetchWater()
  }, [fetchWater])

  const handleAddCup = async (e) => {
    e?.stopPropagation()
    if (!plugin || busy) return
    setBusy(true)
    setErr('')
    try {
      let res = await fetch(api.pluginApiUrl(plugin.id, 'api/checkin'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ cups: 1, note: '桌面小组件打卡' }),
      })
      if (!res.ok) {
        res = await fetch(api.pluginApiUrl(plugin.id, 'api/drink'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ cups: 1 }),
        })
      }
      if (!res.ok) {
        const nextCups = (data?.cups || 0) + 1
        res = await fetch(api.pluginApiUrl(plugin.id, 'api/state'), {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ count: nextCups, cups: nextCups }),
        })
      }
      await fetchWater()
    } catch {
      setErr('打卡失败')
    } finally {
      setBusy(false)
    }
  }

  const handleUndo = async (e) => {
    e?.stopPropagation()
    if (!plugin || busy) return
    setBusy(true)
    try {
      let res = await fetch(api.pluginApiUrl(plugin.id, 'api/undo'), { method: 'POST' })
      if (!res.ok) {
        await fetch(api.pluginApiUrl(plugin.id, 'api/drink/undo'), { method: 'POST' })
      }
      await fetchWater()
    } catch {}
    setBusy(false)
  }

  if (!plugin) {
    return <div className="text-[11px] flex items-center h-full" style={{ color: mutedColor }}>未绑定打卡应用</div>
  }

  const cups = data?.cups ?? 0
  const goal = Math.max(1, data?.goal ?? 8)
  const pct = Math.min(100, Math.round((cups / goal) * 100))

  if (!running) {
    return (
      <div className="h-full flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold flex items-center gap-1 truncate">
            <Droplets size={13} style={{ color: '#0EA5E9' }} /> {plugin.short_name || plugin.name}
          </div>
          <div className="text-[10px] mt-0.5 truncate" style={{ color: mutedColor }}>未启动</div>
        </div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onStartPlugin(plugin) }}
          className="px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
          style={{ backgroundColor: '#0071E3', color: '#fff' }}
        >
          <Power size={11} /> 启动
        </button>
      </div>
    )
  }

  if (size === '1x2') {
    return (
      <div className="h-full flex items-center justify-between gap-1.5">
        <button
          type="button"
          onClick={() => onOpenPlugin(plugin)}
          className="min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer"
          style={{ color: hasWallpaper ? '#fff' : 'var(--ink)' }}
        >
          <div className="text-[11px] font-semibold flex items-center gap-1 truncate">
            <Droplets size={12} style={{ color: '#0EA5E9' }} /> {cups}/{goal}杯
          </div>
          <div className="w-16 h-1.5 rounded-full overflow-hidden mt-1.5" style={{ backgroundColor: 'rgba(14,165,233,0.22)' }}>
            <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: pct >= 100 ? '#22C55E' : '#0EA5E9' }} />
          </div>
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleAddCup}
          className="w-8 h-8 rounded-xl flex items-center justify-center cursor-pointer shrink-0"
          style={{ backgroundColor: '#0071E3', color: '#fff' }}
          title="+1 杯"
        >
          <Plus size={15} />
        </button>
      </div>
    )
  }

  if (size === '2x2') {
    return (
      <div className="h-full flex flex-col justify-between">
        <button
          type="button"
          onClick={() => onOpenPlugin(plugin)}
          className="inline-flex items-center justify-between w-full text-xs font-bold bg-transparent border-0 p-0 cursor-pointer"
          style={{ color: hasWallpaper ? '#fff' : 'var(--ink)' }}
        >
          <span className="inline-flex items-center gap-1 truncate">
            <Droplets size={14} style={{ color: '#0EA5E9' }} /> {plugin.short_name || plugin.name}
          </span>
          <ExternalLink size={11} className="opacity-60 shrink-0" />
        </button>

        <div>
          <div className="flex items-baseline gap-1">
            <span className="text-3xl font-extrabold font-mono leading-none" style={{ color: '#38BDF8' }}>{cups}</span>
            <span className="text-xs" style={{ color: mutedColor }}>/ {goal} 杯</span>
          </div>
          <div className="w-full h-1.5 rounded-full overflow-hidden mt-2" style={{ backgroundColor: 'rgba(14,165,233,0.2)' }}>
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: pct >= 100 ? '#22C55E' : '#0EA5E9' }} />
          </div>
          <div className="text-[10px] mt-1 truncate" style={{ color: mutedColor }}>
            {err || `${data?.ml || cups * 250} ml · ${pct}%`}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            disabled={busy || cups <= 0}
            onClick={handleUndo}
            className="p-1.5 rounded-xl cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
            title="撤销"
          >
            <RotateCcw size={12} />
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleAddCup}
            className="flex-1 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
            style={{ backgroundColor: '#0071E3', color: '#fff' }}
          >
            <Plus size={12} /> 1 杯
          </button>
        </div>
      </div>
    )
  }

  if (size === '2x4') {
    return (
      <div className="h-full flex flex-col justify-between">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => onOpenPlugin(plugin)}
            className="inline-flex items-center gap-1.5 text-sm font-bold bg-transparent border-0 p-0 cursor-pointer"
            style={{ color: hasWallpaper ? '#fff' : 'var(--ink)' }}
          >
            <Droplets size={16} style={{ color: '#0EA5E9' }} />
            <span>{plugin.short_name || plugin.name}</span>
            <ExternalLink size={12} className="opacity-60" />
          </button>
          <span className="text-xs font-mono font-bold" style={{ color: '#38BDF8' }}>
            {cups} / {goal} 杯 ({pct}%)
          </span>
        </div>

        <div className="space-y-1.5">
          <div className="w-full h-2.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(14,165,233,0.2)' }}>
            <div className="h-full rounded-full transition-all duration-300" style={{ width: `${pct}%`, backgroundColor: pct >= 100 ? '#22C55E' : '#0EA5E9' }} />
          </div>
          <div className="text-xs" style={{ color: mutedColor }}>
            {err || `今日已饮 ${data?.ml || cups * 250} ml${data?.streak ? ` · 已连续达标 ${data.streak} 天` : ''}`}
          </div>
        </div>

        <div className="flex items-center justify-end gap-2">
          <button
            type="button"
            disabled={busy || cups <= 0}
            onClick={handleUndo}
            className="px-3 py-1.5 rounded-xl text-xs inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
            style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
          >
            <RotateCcw size={12} /> 撤销
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleAddCup}
            className="px-4 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
            style={{ backgroundColor: '#0071E3', color: '#fff' }}
          >
            <Plus size={13} /> 喝 1 杯
          </button>
        </div>
      </div>
    )
  }

  // Default 1x4
  return (
    <div className="h-full flex items-center justify-between gap-2.5">
      <button
        type="button"
        onClick={() => onOpenPlugin(plugin)}
        className="flex-1 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer space-y-1.5"
        style={{ color: hasWallpaper ? '#fff' : 'var(--ink)' }}
      >
        <div className="flex items-center justify-between gap-2 text-xs font-bold">
          <span className="inline-flex items-center gap-1 truncate">
            <Droplets size={14} style={{ color: '#0EA5E9' }} /> {plugin.short_name || plugin.name}
          </span>
          <span className="font-mono text-[11px]" style={{ color: '#38BDF8' }}>{cups}/{goal} 杯</span>
        </div>
        <div className="w-full h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'rgba(14,165,233,0.2)' }}>
          <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: pct >= 100 ? '#22C55E' : '#0EA5E9' }} />
        </div>
      </button>
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          disabled={busy || cups <= 0}
          onClick={handleUndo}
          className="p-1.5 rounded-xl cursor-pointer disabled:opacity-40"
          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
          title="撤销上一杯"
        >
          <RotateCcw size={13} />
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleAddCup}
          className="px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-0.5 cursor-pointer"
          style={{ backgroundColor: '#0071E3', color: '#fff' }}
        >
          <Plus size={12} /> 1 杯
        </button>
      </div>
    </div>
  )
}

/**
 * 3. App Widget (MusicMG): Backed by persistent widgetMusicStore so audio keeps playing across screens/tabs
 *    and seamlessly hands off to GlobalVinylPlayer whenever this widget is not visible!
 */
function MusicAppWidget({ plugin, size = '2x4', onOpenPlugin, onStartPlugin, hasWallpaper }) {
  const [, forceUpdate] = useState(0)
  const [coverFailed, setCoverFailed] = useState(false)
  const running = !!plugin?.status?.running
  const mutedColor = hasWallpaper ? 'rgba(255,255,255,0.75)' : 'var(--ink-secondary)'

  useEffect(() => widgetMusic.subscribe(() => forceUpdate((n) => n + 1)), [])

  useEffect(() => {
    if (plugin && running) {
      void widgetMusic.loadPlaylists(plugin.id)
    }
  }, [plugin, running])

  const currentTrack = widgetMusic.currentTrack
  const playing = widgetMusic.playing
  const loading = widgetMusic.loading
  const musicErr = widgetMusic.error
  const playlists = widgetMusic.playlists
  const selectedPlaylist = widgetMusic.selectedPlaylist

  useEffect(() => {
    setCoverFailed(false)
  }, [currentTrack?.id])

  const handleNext = (e) => {
    e?.stopPropagation()
    void widgetMusic.next()
  }

  const handlePrev = (e) => {
    e?.stopPropagation()
    widgetMusic.prev()
  }

  const handleTogglePlay = (e) => {
    e?.stopPropagation()
    widgetMusic.toggle()
  }

  if (!plugin) {
    return <div className="text-xs flex items-center h-full" style={{ color: mutedColor }}>未检测到本地音乐库</div>
  }

  const trackTitle = currentTrack
    ? (currentTrack.new_title || currentTrack.orig_title || currentTrack.title || currentTrack.file_name || '未知曲目')
    : '点击随机开听'
  const trackArtist = currentTrack
    ? (currentTrack.new_artist || currentTrack.orig_artist || currentTrack.new_album_artist || currentTrack.orig_album_artist || currentTrack.artist || '本地音乐库')
    : (loading ? '正在加载曲库...' : '支持歌单随机播放')

  const renderCover = (pxClass) => (
    <div
      className={`${pxClass} rounded-xl shrink-0 overflow-hidden flex items-center justify-center`}
      style={{ backgroundColor: 'var(--accent-soft)' }}
    >
      {currentTrack && !coverFailed ? (
        <img
          key={currentTrack.id}
          src={api.pluginApiUrl(plugin.id, `api/tracks/${currentTrack.id}/cover/new`)}
          onError={(e) => {
            const el = e.currentTarget
            if (!el.dataset.triedOrig) {
              el.dataset.triedOrig = '1'
              el.src = api.pluginApiUrl(plugin.id, `api/tracks/${currentTrack.id}/cover/orig`)
            } else {
              setCoverFailed(true)
            }
          }}
          alt=""
          className="w-full h-full object-cover"
        />
      ) : (
        <Music size={18} style={{ color: 'var(--accent)' }} />
      )}
    </div>
  )

  const audioEl = null

  if (!running) {
    return (
      <div className="h-full flex items-center justify-between gap-2">
        {audioEl}
        <div className="min-w-0">
          <div className="text-xs font-bold flex items-center gap-1 truncate">
            <Music size={13} style={{ color: '#0071E3' }} /> 随心听歌
          </div>
          <div className="text-[10px] mt-0.5 truncate" style={{ color: mutedColor }}>服务未启动</div>
        </div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onStartPlugin(plugin) }}
          className="px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
          style={{ backgroundColor: '#0071E3', color: '#fff' }}
        >
          <Power size={11} /> 启动
        </button>
      </div>
    )
  }

  if (size === '1x2') {
    return (
      <div className="h-full flex items-center justify-between gap-1.5">
        {audioEl}
        {renderCover('w-9 h-9')}
        <div className="flex-1 min-w-0">
          <div className="text-[11px] font-semibold truncate">{trackTitle}</div>
          <div className="flex items-center gap-1 mt-1">
            <button type="button" onClick={handlePrev} className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}>
              <SkipBack size={11} />
            </button>
            <button type="button" onClick={handleTogglePlay} className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: '#0071E3', color: '#fff' }}>
              {playing ? <Pause size={11} /> : <Play size={11} />}
            </button>
            <button type="button" onClick={handleNext} className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}>
              <SkipForward size={11} />
            </button>
          </div>
        </div>
      </div>
    )
  }

  if (size === '1x4') {
    return (
      <div className="h-full flex items-center justify-between gap-2.5">
        {audioEl}
        <button
          type="button"
          onClick={() => onOpenPlugin(plugin)}
          className="flex items-center gap-2.5 min-w-0 flex-1 text-left bg-transparent border-0 p-0 cursor-pointer"
          style={{ color: hasWallpaper ? '#fff' : 'var(--ink)' }}
        >
          {renderCover('w-11 h-11')}
          <div className="min-w-0">
            <div className="text-xs font-semibold truncate">{trackTitle}</div>
            <div className="text-[11px] truncate" style={{ color: mutedColor }}>{musicErr || trackArtist}</div>
          </div>
        </button>
        <div className="flex items-center gap-1 shrink-0">
          <button type="button" onClick={handlePrev} className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }} title="上一首">
            <SkipBack size={13} />
          </button>
          <button type="button" onClick={handleTogglePlay} className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: '#0071E3', color: '#fff' }} title={playing ? '暂停' : '播放'}>
            {playing ? <Pause size={14} /> : <Play size={14} />}
          </button>
          <button type="button" onClick={handleNext} className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }} title="下一首">
            {currentTrack ? <SkipForward size={13} /> : <Shuffle size={13} />}
          </button>
        </div>
      </div>
    )
  }

  if (size === '2x2') {
    return (
      <div className="h-full flex flex-col justify-between">
        {audioEl}
        <div className="flex items-center justify-between gap-2">
          {renderCover('w-12 h-12')}
          <button
            type="button"
            onClick={() => onOpenPlugin(plugin)}
            className="p-1.5 rounded-lg bg-transparent border-0 cursor-pointer opacity-70"
            style={{ color: hasWallpaper ? '#fff' : 'var(--ink)' }}
            title="打开音乐库"
          >
            <ExternalLink size={13} />
          </button>
        </div>
        <div className="min-w-0">
          <div className="text-xs font-bold truncate">{trackTitle}</div>
          <div className="text-[10px] truncate mt-0.5" style={{ color: mutedColor }}>{musicErr || trackArtist}</div>
        </div>
        <div className="flex items-center justify-between gap-1">
          <button type="button" onClick={handlePrev} className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }} title="上一首">
            <SkipBack size={13} />
          </button>
          <button type="button" onClick={handleTogglePlay} className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: '#0071E3', color: '#fff' }} title={playing ? '暂停' : '播放'}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button type="button" onClick={handleNext} className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }} title="下一首">
            <SkipForward size={13} />
          </button>
        </div>
      </div>
    )
  }

  // Default 2x4 rich player
  return (
    <div className="h-full flex flex-col justify-between">
      {audioEl}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenPlugin(plugin)}
          className="inline-flex items-center gap-1.5 text-xs font-bold bg-transparent border-0 p-0 cursor-pointer"
          style={{ color: hasWallpaper ? '#fff' : 'var(--ink)' }}
        >
          <Music size={14} style={{ color: '#0071E3' }} />
          <span>随心听歌 · MusicMG</span>
          <ExternalLink size={11} className="opacity-60" />
        </button>

        <select
          value={selectedPlaylist}
          onClick={(e) => e.stopPropagation()}
          onChange={(e) => {
            widgetMusic.setSelectedPlaylist(e.target.value)
          }}
          className="text-[11px] rounded-lg px-2 py-0.5 outline-none max-w-[125px] truncate"
          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)', border: '1px solid var(--border)' }}
        >
          <option value="">全部曲库</option>
          {playlists.map((pl) => (
            <option key={pl.id} value={pl.id}>
              {pl.name || pl.title || `歌单 ${pl.id}`}
            </option>
          ))}
        </select>
      </div>

      <div className="flex items-center gap-3 min-w-0">
        {renderCover('w-14 h-14')}
        <div className="min-w-0 flex-1">
          <div className="text-sm font-bold truncate">{trackTitle}</div>
          <div className="text-xs truncate mt-0.5" style={{ color: mutedColor }}>{musicErr || trackArtist}</div>
        </div>
      </div>

      <div className="flex items-center justify-between gap-2">
        <span className="text-[10px]" style={{ color: mutedColor }}>
          {selectedPlaylist ? '歌单随机' : '全库随机'}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" onClick={handlePrev} className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }} title="上一首">
            <SkipBack size={14} />
          </button>
          <button type="button" onClick={handleTogglePlay} className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: '#0071E3', color: '#fff' }} title={playing ? '暂停' : '播放'}>
            {playing ? <Pause size={15} /> : <Play size={15} />}
          </button>
          <button type="button" onClick={handleNext} className="w-8 h-8 rounded-full flex items-center justify-center cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }} title="下一首">
            {currentTrack ? <SkipForward size={14} /> : <Shuffle size={14} />}
          </button>
        </div>
      </div>
    </div>
  )
}

/**
 * 4. Generic Declarative Plugin Widget (app-custom):
 *    Any plugin declaring `widget: { title, endpoint, default_size }` in toolbox.json automatically works here!
 */
function GenericPluginWidget({ widget, plugin, size = '2x2', onOpenPlugin, onStartPlugin, hasWallpaper }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const running = !!plugin?.status?.running
  const mutedColor = hasWallpaper ? 'rgba(255,255,255,0.78)' : 'var(--ink-secondary)'
  const endpoint = (plugin?.widget?.endpoint || widget.endpoint || '/api/widget').replace(/^\/+/, '')

  const loadData = useCallback(async () => {
    if (!plugin || !running) return
    setErr('')
    try {
      const r = await fetch(api.pluginApiUrl(plugin.id, endpoint))
      if (!r.ok) {
        setErr(`加载失败 (${r.status})`)
        return
      }
      setData(await r.json())
    } catch {
      setErr('无法读取小组件数据')
    }
  }, [plugin, running, endpoint])

  useEffect(() => {
    void loadData()
  }, [loadData])

  const runAction = async (act, e) => {
    e?.stopPropagation()
    if (!plugin || busy) return
    setBusy(true)
    try {
      await fetch(api.pluginApiUrl(plugin.id, String(act.path || '').replace(/^\/+/, '')), {
        method: (act.method || 'POST').toUpperCase(),
        headers: { 'Content-Type': 'application/json' },
        body: act.body ? JSON.stringify(act.body) : undefined,
      })
      await loadData()
    } catch {
      setErr('操作失败')
    } finally {
      setBusy(false)
    }
  }

  if (!plugin) {
    return <div className="text-[11px] flex items-center h-full" style={{ color: mutedColor }}>未找到绑定工具</div>
  }

  const accent = data?.accent || plugin.accent_color || '#4F46E5'
  const title = data?.title || plugin.widget?.title || plugin.short_name || plugin.name
  const actions = Array.isArray(data?.actions) ? data.actions : []
  const hasProgress = typeof data?.progress === 'number'
  const pct = hasProgress ? Math.max(0, Math.min(100, Math.round(data.progress))) : 0

  if (!running) {
    return (
      <div className="h-full flex items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="text-xs font-bold flex items-center gap-1 truncate">
            <Sparkles size={13} style={{ color: accent }} /> {title}
          </div>
          <div className="text-[10px] mt-0.5 truncate" style={{ color: mutedColor }}>服务未启动</div>
        </div>
        <button
          type="button"
          onClick={(e) => { e.stopPropagation(); onStartPlugin(plugin) }}
          className="px-2.5 py-1 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0"
          style={{ backgroundColor: accent, color: '#fff' }}
        >
          <Power size={11} /> 启动
        </button>
      </div>
    )
  }

  if (size === '1x2' || size === '1x4') {
    return (
      <div className="h-full flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => onOpenPlugin(plugin)}
          className="flex-1 min-w-0 text-left bg-transparent border-0 p-0 cursor-pointer"
          style={{ color: hasWallpaper ? '#fff' : 'var(--ink)' }}
        >
          <div className="text-xs font-bold truncate flex items-center gap-1">
            <Sparkles size={12} style={{ color: accent }} /> {title}
          </div>
          <div className="text-[11px] truncate mt-0.5" style={{ color: mutedColor }}>
            {err || `${data?.value ?? '—'}${data?.subtitle ? ` · ${data.subtitle}` : ''}`}
          </div>
        </button>
        {actions.slice(0, size === '1x2' ? 1 : 2).map((act, idx) => (
          <button
            key={idx}
            type="button"
            disabled={busy}
            onClick={(e) => runAction(act, e)}
            className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold cursor-pointer shrink-0"
            style={{ backgroundColor: idx === 0 ? accent : 'var(--surface-subtle)', color: idx === 0 ? '#fff' : 'var(--ink)' }}
          >
            {act.label}
          </button>
        ))}
      </div>
    )
  }

  return (
    <div className="h-full flex flex-col justify-between">
      <button
        type="button"
        onClick={() => onOpenPlugin(plugin)}
        className="inline-flex items-center justify-between w-full text-xs font-bold bg-transparent border-0 p-0 cursor-pointer"
        style={{ color: hasWallpaper ? '#fff' : 'var(--ink)' }}
      >
        <span className="inline-flex items-center gap-1 truncate">
          <Sparkles size={13} style={{ color: accent }} /> {title}
        </span>
        <ExternalLink size={11} className="opacity-60 shrink-0" />
      </button>

      <div>
        <div className="text-2xl font-extrabold font-mono leading-tight truncate" style={{ color: accent }}>
          {data?.value ?? '—'}
        </div>
        {hasProgress && (
          <div className="w-full h-1.5 rounded-full overflow-hidden mt-1.5" style={{ backgroundColor: 'rgba(148,163,184,0.22)' }}>
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, backgroundColor: accent }} />
          </div>
        )}
        <div className="text-[11px] mt-1 truncate" style={{ color: mutedColor }}>
          {err || data?.subtitle || ''}
        </div>
      </div>

      {actions.length > 0 && (
        <div className="flex items-center gap-1.5">
          {actions.slice(0, 2).map((act, idx) => (
            <button
              key={idx}
              type="button"
              disabled={busy}
              onClick={(e) => runAction(act, e)}
              className="flex-1 py-1.5 px-2 rounded-xl text-xs font-semibold cursor-pointer truncate"
              style={{
                backgroundColor: idx === 0 ? accent : 'var(--surface-subtle)',
                color: idx === 0 ? '#fff' : 'var(--ink)',
              }}
            >
              {act.label}
            </button>
          ))}
        </div>
      )}
    </div>
  )
}

/**
 * Widget Card Wrapper (Fits 4-column grid with exact 1x2 / 1x4 / 2x2 / 2x4 dimensions)
 */
export function DesktopWidgetCard({
  widget,
  plugins,
  editMode,
  totalPages,
  hasWallpaper,
  onRemove,
  onMovePage,
  onResize,
  onOpenPlugin,
  onStartPlugin,
}) {
  const pluginMap = useMemo(() => {
    const m = {}
    for (const p of plugins) m[p.id] = p
    return m
  }, [plugins])

  const wType = widget.widgetType || widget.type
  const wSize = widget.size || (wType === 'app-music' ? '2x4' : '1x4')

  const cardClass = hasWallpaper
    ? 'rounded-[20px] p-3 border shadow-lg relative transition h-full w-full overflow-hidden'
    : 'ui-card rounded-[20px] p-3 relative transition h-full w-full overflow-hidden'

  const cardStyle = hasWallpaper
    ? {
        backgroundColor: 'rgba(24, 27, 36, 0.56)',
        backdropFilter: 'blur(20px) saturate(180%)',
        WebkitBackdropFilter: 'blur(20px) saturate(180%)',
        borderColor: 'rgba(255,255,255,0.22)',
        color: '#FFFFFF',
      }
    : undefined

  return (
    <div className={cardClass} style={cardStyle}>
      {editMode && (
        <div
          className="absolute top-1.5 right-1.5 z-20 flex items-center gap-1 px-1.5 py-0.5 rounded-full bg-slate-900/85 text-white text-[10px] border border-white/20 shadow"
          onPointerDown={(e) => e.stopPropagation()}
        >
          {onResize && (
            <button
              type="button"
              onClick={(e) => { e.stopPropagation(); onResize(widget.id, getNextWidgetSize(wSize)) }}
              className="px-1.5 py-0.5 rounded-full bg-indigo-500/80 text-white inline-flex items-center gap-0.5 cursor-pointer border-0"
              title="切换小组件尺寸"
            >
              <Maximize2 size={9} /> {wSize.replace('x', '×')}
            </button>
          )}
          {totalPages > 1 && onMovePage && (
            <>
              <button
                type="button"
                disabled={(widget.page || 0) <= 0}
                onClick={(e) => { e.stopPropagation(); onMovePage(widget.id, Math.max(0, (widget.page || 0) - 1)) }}
                className="p-0.5 rounded-full bg-white/15 text-white disabled:opacity-30 cursor-pointer border-0"
                title="移到上一屏"
              >
                <ChevronLeft size={11} />
              </button>
              <button
                type="button"
                disabled={(widget.page || 0) >= totalPages - 1}
                onClick={(e) => { e.stopPropagation(); onMovePage(widget.id, Math.min(totalPages - 1, (widget.page || 0) + 1)) }}
                className="p-0.5 rounded-full bg-white/15 text-white disabled:opacity-30 cursor-pointer border-0"
                title="移到下一屏"
              >
                <ChevronRight size={11} />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={(e) => { e.stopPropagation(); onRemove(widget.id) }}
            className="p-0.5 rounded-full bg-red-500/90 text-white cursor-pointer border-0"
            title="移除小组件"
          >
            <X size={11} />
          </button>
        </div>
      )}

      {wType === 'sys-clock' && (
        <SystemClockWidget plugins={plugins} size={wSize} hasWallpaper={hasWallpaper} />
      )}
      {wType === 'app-water' && (
        <WaterAppWidget
          widget={widget}
          plugin={pluginMap[widget.app_id] || plugins.find((p) => p.name.includes('喝水') || p.category === 'wish')}
          size={wSize}
          onOpenPlugin={onOpenPlugin}
          onStartPlugin={onStartPlugin}
          hasWallpaper={hasWallpaper}
        />
      )}
      {wType === 'app-music' && (
        <MusicAppWidget
          plugin={pluginMap['musicmg']}
          size={wSize}
          onOpenPlugin={onOpenPlugin}
          onStartPlugin={onStartPlugin}
          hasWallpaper={hasWallpaper}
        />
      )}
      {wType === 'app-custom' && (
        <GenericPluginWidget
          widget={widget}
          plugin={pluginMap[widget.app_id]}
          size={wSize}
          onOpenPlugin={onOpenPlugin}
          onStartPlugin={onStartPlugin}
          hasWallpaper={hasWallpaper}
        />
      )}
    </div>
  )
}

/**
 * Widget Gallery Picker Modal (with Size Selector: 1x2, 1x4, 2x2, 2x4)
 */
export function WidgetPickerModal({ open, onClose, plugins, activePage, totalPages, onAddWidget }) {
  const [targetPage, setTargetPage] = useState(activePage || 0)
  const [pickedSize, setPickedSize] = useState('1x4')

  useEffect(() => {
    if (open) setTargetPage(activePage || 0)
  }, [open, activePage])

  if (!open) return null

  const musicPlugin = plugins.find((p) => p.id === 'musicmg')
  const declarativeWidgetPlugins = plugins.filter((p) => p.widget && typeof p.widget === 'object')
  const declaredIds = new Set(declarativeWidgetPlugins.map((p) => p.id))
  const waterLikePlugins = plugins.filter(
    (p) => !declaredIds.has(p.id) && (p.name.includes('喝水') || p.name.includes('打卡') || p.category === 'wish')
  )

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="ui-card w-full max-w-md max-h-[84vh] overflow-auto p-5 space-y-4"
      >
        <div className="flex items-center justify-between">
          <div>
            <h3 className="text-base font-bold m-0 flex items-center gap-1.5">
              <LayoutGrid size={17} style={{ color: 'var(--accent)' }} /> 添加桌面小组件
            </h3>
            <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
              支持 1×2 / 1×4 / 2×2 / 2×4 四种规格，添加后可与图标自由混排拖拽
            </p>
          </div>
          <button onClick={onClose} className="p-1 rounded-lg cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
            <X size={18} />
          </button>
        </div>

        {/* Size Selector */}
        <div className="space-y-1.5">
          <div className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>选择小组件规格（行×列）：</div>
          <div className="grid grid-cols-4 gap-1.5">
            {WIDGET_SIZES.map((sz) => (
              <button
                key={sz.id}
                type="button"
                onClick={() => setPickedSize(sz.id)}
                className="py-1.5 rounded-xl text-xs font-semibold cursor-pointer transition"
                style={{
                  backgroundColor: pickedSize === sz.id ? 'var(--accent)' : 'var(--surface-subtle)',
                  color: pickedSize === sz.id ? '#fff' : 'var(--ink)',
                }}
              >
                {sz.label}
              </button>
            ))}
          </div>
        </div>

        {/* Target screen selector */}
        <div className="flex flex-wrap items-center justify-between gap-2 ui-subtle rounded-xl px-3 py-2 text-xs">
          <span style={{ color: 'var(--ink-secondary)' }}>添加到哪一屏：</span>
          <div className="flex flex-wrap items-center gap-1.5">
            {Array.from({ length: Math.max(2, totalPages) }).map((_, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => setTargetPage(idx)}
                className="px-2.5 py-1 rounded-lg font-medium cursor-pointer"
                style={{
                  backgroundColor: targetPage === idx ? 'var(--accent)' : 'var(--surface)',
                  color: targetPage === idx ? '#fff' : 'var(--ink)',
                }}
              >
                第 {idx + 1} 屏
              </button>
            ))}
          </div>
        </div>

        {/* Section 1: System Default Widgets */}
        <div className="space-y-2">
          <div className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
            系统默认小组件
          </div>
          <div className="ui-subtle rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                <Clock size={18} />
              </div>
              <div className="min-w-0">
                <div className="text-sm font-semibold">桌面时钟与服务概览</div>
                <div className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                  实时时间、日期星期与在线服务统计
                </div>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                onAddWidget({ id: `w_clock_${Date.now()}`, type: 'sys-clock', size: pickedSize, page: targetPage })
                onClose()
              }}
              className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
              style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
            >
              + 添加
            </button>
          </div>
        </div>

        {/* Section 2: App-Contributed Widgets */}
        <div className="space-y-2">
          <div className="text-xs font-bold" style={{ color: 'var(--ink-secondary)' }}>
            来自已装应用的小组件
          </div>

          {musicPlugin && (
            <div className="ui-subtle rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(0,113,227,0.14)', color: '#0071E3' }}>
                  <Music size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">随心听歌 · 本地音乐库</div>
                  <div className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                    封面展示、歌单随机、上一首/暂停/下一首
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onAddWidget({ id: `w_music_${Date.now()}`, type: 'app-music', app_id: 'musicmg', size: pickedSize, page: targetPage })
                  onClose()
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                style={{ backgroundColor: '#0071E3', color: '#fff' }}
              >
                + 添加
              </button>
            </div>
          )}

          {declarativeWidgetPlugins.map((dp) => (
            <div key={dp.id} className="ui-subtle rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'var(--accent-soft)', color: dp.accent_color || 'var(--accent)' }}>
                  <Sparkles size={18} />
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{dp.widget.title || dp.name} · 专属小组件</div>
                  <div className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                    由「{dp.name}」自动提供（标准小组件协议）
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onAddWidget({
                    id: `w_custom_${dp.id}_${Date.now()}`,
                    type: 'app-custom',
                    app_id: dp.id,
                    endpoint: dp.widget.endpoint || '/api/widget',
                    size: pickedSize,
                    page: targetPage,
                  })
                  onClose()
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                style={{ backgroundColor: dp.accent_color || 'var(--accent)', color: '#fff' }}
              >
                + 添加
              </button>
            </div>
          ))}

          {waterLikePlugins.map((wp) => (
            <div key={wp.id} className="ui-subtle rounded-2xl p-3.5 flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(14,165,233,0.14)', color: '#0284C7' }}>
                  {wp.name.includes('喝水') ? <Droplets size={18} /> : <Sparkles size={18} />}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold">{wp.name} · 快捷打卡</div>
                  <div className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                    实时进度条与一键 +1 / 撤销打卡
                  </div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  onAddWidget({ id: `w_water_${Date.now()}`, type: 'app-water', app_id: wp.id, size: pickedSize, page: targetPage })
                  onClose()
                }}
                className="px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 cursor-pointer"
                style={{ backgroundColor: '#0284C7', color: '#fff' }}
              >
                + 添加
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
