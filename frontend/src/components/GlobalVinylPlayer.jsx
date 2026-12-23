import React, { useEffect, useRef, useState } from 'react'
import { SkipBack, SkipForward, Play, Pause, Music, X } from 'lucide-react'
import { widgetMusic } from '../widgetMusicStore'

const BTN_SIZE = 56
const HALF = BTN_SIZE / 2
const SNAP_THRESHOLD = 74

function fmtTime(sec) {
  if (!sec || !isFinite(sec)) return '0:00'
  const m = Math.floor(sec / 60)
  const s = Math.floor(sec % 60)
  return `${m}:${s < 10 ? '0' : ''}${s}`
}

function loadSavedPos() {
  try {
    const raw = localStorage.getItem('myappmg_vinyl_pos')
    if (raw) {
      const p = JSON.parse(raw)
      if (typeof p.y === 'number') return p
    }
  } catch {}
  return { x: window.innerWidth - BTN_SIZE - 12, y: Math.max(120, window.innerHeight - 160), docked: 'right' }
}

export default function GlobalVinylPlayer({
  activeAppId,
  musicWidgetVisible = false,
  musicIframeRef,
  onOpenMusicApp,
  onCloseMusicSession,
}) {
  const [state, setState] = useState({
    hasTrack: false,
    playing: false,
    title: '未播放',
    artist: '',
    coverUrl: '',
    currentTime: 0,
    duration: 0,
  })
  const [expanded, setExpanded] = useState(false)
  const [pos, setPos] = useState(loadSavedPos) // { x, y, docked: 'left'|'right'|null }
  const [dragging, setDragging] = useState(false)

  const dragRef = useRef(null)
  const didDragRef = useRef(false)

  const getController = () => {
    let iframeCtrl = null
    try {
      iframeCtrl = musicIframeRef?.current?.contentWindow?.__MUSICMG_LIVE__ || null
    } catch {}
    const iState = iframeCtrl?.getState?.()
    const wState = widgetMusic.getState()
    // Prefer whichever source is actively playing; otherwise whichever has a track loaded
    if (iState?.playing) return iframeCtrl
    if (wState.playing) return widgetMusic
    if (iState?.hasTrack) return iframeCtrl
    if (wState.hasTrack) return widgetMusic
    return iframeCtrl || widgetMusic
  }

  // Register mutual-exclusion hook so widgetMusic pauses MusicMG iframe when widget starts playing
  useEffect(() => {
    window.__MYAPPMG_PAUSE_IFRAME_MUSIC__ = () => {
      try {
        const ctrl = musicIframeRef?.current?.contentWindow?.__MUSICMG_LIVE__
        if (ctrl?.getState?.()?.playing) ctrl.toggle()
      } catch {}
    }
    return () => {
      delete window.__MYAPPMG_PAUSE_IFRAME_MUSIC__
    }
  }, [musicIframeRef])

  // Poll live state from persistent MusicMG iframe & widgetMusicStore (with 2-way mutual exclusion)
  useEffect(() => {
    const sync = () => {
      try {
        const iframeCtrl = musicIframeRef?.current?.contentWindow?.__MUSICMG_LIVE__
        if (iframeCtrl?.getState?.()?.playing && !widgetMusic.audio.paused) {
          widgetMusic.audio.pause()
        }
      } catch {}
      const ctrl = getController()
      if (!ctrl) return
      const st = ctrl.getState()
      setState((prev) => {
        if (
          prev.hasTrack === st.hasTrack &&
          prev.playing === st.playing &&
          prev.title === st.title &&
          prev.artist === st.artist &&
          prev.coverUrl === st.coverUrl &&
          Math.abs(prev.currentTime - st.currentTime) < 0.4 &&
          prev.duration === st.duration
        ) {
          return prev
        }
        return st
      })
    }
    sync()
    const timer = setInterval(sync, 400)
    return () => clearInterval(timer)
  }, [musicIframeRef])

  // Keep inside viewport on window resize
  useEffect(() => {
    const onResize = () => {
      setPos((p) => {
        const y = Math.max(60, Math.min(window.innerHeight - BTN_SIZE - 70, p.y))
        if (p.docked === 'right') return { ...p, x: window.innerWidth - BTN_SIZE - 12, y }
        if (p.docked === 'left') return { ...p, x: 12, y }
        return { ...p, x: Math.max(12, Math.min(window.innerWidth - BTN_SIZE - 12, p.x)), y }
      })
    }
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const savePos = (next) => {
    setPos(next)
    try { localStorage.setItem('myappmg_vinyl_pos', JSON.stringify(next)) } catch {}
  }

  const handlePointerDown = (e) => {
    if (e.button && e.button !== 0) return
    e.currentTarget.setPointerCapture?.(e.pointerId)
    didDragRef.current = false
    const startLeft = computeRenderedLeft()
    dragRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      originX: startLeft,
      originY: pos.y,
    }
    setDragging(true)
  }

  const handlePointerMove = (e) => {
    const d = dragRef.current
    if (!d) return
    const dx = e.clientX - d.startX
    const dy = e.clientY - d.startY
    if (Math.hypot(dx, dy) > 6) {
      didDragRef.current = true
      if (expanded) setExpanded(false)
    }
    if (!didDragRef.current) return
    const nx = Math.max(-HALF, Math.min(window.innerWidth - HALF, d.originX + dx))
    const ny = Math.max(52, Math.min(window.innerHeight - BTN_SIZE - 64, d.originY + dy))
    setPos({ x: nx, y: ny, docked: null })
  }

  const handlePointerUp = () => {
    const d = dragRef.current
    dragRef.current = null
    setDragging(false)
    if (!d) return

    if (!didDragRef.current) {
      // It was a tap! Toggle expanded popover (popping out if docked)
      setExpanded((v) => !v)
      return
    }

    // Snap & half-hide if released near left or right edge
    setPos((cur) => {
      const centerX = cur.x + HALF
      let next
      if (centerX < SNAP_THRESHOLD) {
        next = { x: 12, y: cur.y, docked: 'left' }
      } else if (centerX > window.innerWidth - SNAP_THRESHOLD) {
        next = { x: window.innerWidth - BTN_SIZE - 12, y: cur.y, docked: 'right' }
      } else {
        next = {
          x: Math.max(12, Math.min(window.innerWidth - BTN_SIZE - 12, cur.x)),
          y: cur.y,
          docked: null,
        }
      }
      try { localStorage.setItem('myappmg_vinyl_pos', JSON.stringify(next)) } catch {}
      return next
    })
  }

  const computeRenderedLeft = () => {
    if (dragging) return pos.x
    if (pos.docked === 'left') return expanded ? 14 : -HALF
    if (pos.docked === 'right') return expanded ? window.innerWidth - BTN_SIZE - 14 : window.innerWidth - HALF
    return pos.x
  }

  const showFloating = state.hasTrack && activeAppId !== 'musicmg' && !musicWidgetVisible
  if (!showFloating) return null

  const renderedLeft = computeRenderedLeft()
  const popoverW = 280
  const popoverLeft = Math.max(
    12,
    Math.min(
      window.innerWidth - popoverW - 12,
      renderedLeft > window.innerWidth / 2 ? renderedLeft - popoverW + BTN_SIZE : renderedLeft
    )
  )
  const showPopoverAbove = pos.y > 240
  const popoverTop = showPopoverAbove ? Math.max(60, pos.y - 208) : Math.min(window.innerHeight - 230, pos.y + BTN_SIZE + 12)

  return (
    <>
      {/* Click-outside backdrop to collapse popover & tuck half-vinyl back to edge */}
      {expanded && (
        <div
          className="fixed inset-0 z-[70]"
          onClick={() => setExpanded(false)}
        />
      )}

      {/* Expanded Floating Frosted Mini-Player */}
      {expanded && (
        <div
          className="fixed z-[75] rounded-2xl p-4 ui-glass-bar border shadow-2xl space-y-3"
          style={{ width: popoverW, left: popoverLeft, top: popoverTop }}
          onClick={(e) => e.stopPropagation()}
        >
          <div className="flex items-center gap-3">
            <div
              className={`w-12 h-12 rounded-full shrink-0 overflow-hidden border-2 border-black/40 shadow-md flex items-center justify-center bg-slate-900 ${
                state.playing ? 'animate-vinyl-spin' : ''
              }`}
              style={{ animationPlayState: state.playing ? 'running' : 'paused' }}
            >
              {state.coverUrl ? (
                <img src={state.coverUrl} alt="" className="w-full h-full object-cover" />
              ) : (
                <span className="text-white text-sm">♪</span>
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-sm font-bold truncate" style={{ color: 'var(--ink)' }}>
                {state.title}
              </div>
              <div className="text-xs truncate" style={{ color: 'var(--ink-secondary)' }}>
                {state.artist}
              </div>
            </div>
            <button
              onClick={() => {
                getController()?.stop()
                setExpanded(false)
                onCloseMusicSession?.()
              }}
              className="p-1.5 rounded-lg cursor-pointer shrink-0"
              style={{ color: 'var(--ink-muted)' }}
              title="停止并关闭悬浮黑胶"
            >
              <X size={15} />
            </button>
          </div>

          <div className="flex items-center gap-2 text-[10px] font-mono" style={{ color: 'var(--ink-secondary)' }}>
            <span>{fmtTime(state.currentTime)}</span>
            <input
              type="range"
              min={0}
              max={state.duration || 100}
              value={state.currentTime}
              step={0.5}
              onChange={(e) => {
                const v = Number(e.target.value)
                getController()?.seek(v)
                setState((s) => ({ ...s, currentTime: v }))
              }}
              className="flex-1 h-1 accent-indigo-500 cursor-pointer"
            />
            <span>{fmtTime(state.duration)}</span>
          </div>

          <div className="flex items-center justify-center gap-5">
            <button
              onClick={() => getController()?.prev()}
              className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
              title="上一首"
            >
              <SkipBack size={16} />
            </button>
            <button
              onClick={() => {
                getController()?.toggle()
                setTimeout(() => {
                  const st = getController()?.getState()
                  if (st) setState(st)
                }, 80)
              }}
              className="w-11 h-11 rounded-full flex items-center justify-center cursor-pointer shadow-lg"
              style={{ backgroundColor: '#0071E3', color: '#fff' }}
              title={state.playing ? '暂停' : '播放'}
            >
              {state.playing ? <Pause size={18} /> : <Play size={18} className="ml-0.5" />}
            </button>
            <button
              onClick={() => getController()?.next()}
              className="w-9 h-9 rounded-full flex items-center justify-center cursor-pointer"
              style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
              title="下一首"
            >
              <SkipForward size={16} />
            </button>
          </div>

          <button
            onClick={() => {
              setExpanded(false)
              onOpenMusicApp()
            }}
            className="w-full py-2 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
            style={{ backgroundColor: 'rgba(0, 113, 227, 0.14)', color: '#0071E3' }}
          >
            <Music size={14} /> 打开本地音乐库
          </button>
        </div>
      )}

      {/* Draggable & Edge-Docking Spinning Black Vinyl Disc */}
      <div
        role="button"
        tabIndex={0}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onContextMenu={(e) => e.preventDefault()}
        title={`${state.title} - ${state.artist}（可拖拽，靠左右边缘自动吸附）`}
        className="fixed z-[75] rounded-full select-none cursor-grab active:cursor-grabbing"
        style={{
          width: BTN_SIZE,
          height: BTN_SIZE,
          left: renderedLeft,
          top: pos.y,
          touchAction: 'none',
          WebkitTouchCallout: 'none',
          transition: dragging ? 'none' : 'left 240ms cubic-bezier(0.22, 1, 0.36, 1), top 200ms ease',
          background:
            'radial-gradient(circle, #18181b 0%, #09090b 45%, #27272a 48%, #09090b 52%, #1f1f23 68%, #09090b 72%, #27272a 86%, #09090b 100%)',
          boxShadow: '0 8px 24px rgba(0, 0, 0, 0.44), inset 0 0 0 1.5px rgba(255,255,255,0.16)',
        }}
      >
        <div
          className={`w-full h-full rounded-full flex items-center justify-center relative pointer-events-none ${
            state.playing ? 'animate-vinyl-spin' : ''
          }`}
          style={{ animationPlayState: state.playing ? 'running' : 'paused' }}
        >
          <div className="w-8 h-8 rounded-full overflow-hidden border border-white/25 bg-slate-800 flex items-center justify-center text-[11px] text-white relative">
            {state.coverUrl && (
              <img
                src={state.coverUrl}
                alt=""
                draggable={false}
                className="w-full h-full object-cover pointer-events-none"
              />
            )}
            <span className="absolute w-1.5 h-1.5 rounded-full bg-zinc-950 border border-white/40" />
          </div>
        </div>
      </div>
    </>
  )
}
