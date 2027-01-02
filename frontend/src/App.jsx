import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import {
  LayoutGrid,
  Smartphone,
  Puzzle,
  Settings,
  Sun,
  Moon,
  Play,
  Square,
  RotateCw,
  QrCode,
  Terminal,
  ExternalLink,
  Plus,
  Trash2,
  FolderOpen,
  Wifi,
  HardDrive,
  RefreshCw,
  Check,
  Copy,
  Power,
  Wrench,
  HelpCircle,
  Grid3x3,
  ListFilter,
  Image as ImageIcon,
  Sparkles,
  Search,
  Upload,
  ChevronRight,
  ChevronLeft,
  Palette,
  Pencil,
  History,
  Download,
  Database,
  RotateCcw,
  CheckCircle2,
  UserCog,
  Loader2,
} from 'lucide-react'
import { api } from './api'
import ToolIcon from './components/ToolIcon'
import QrModal from './components/QrModal'
import LogsModal from './components/LogsModal'
import InstallPluginModal from './components/InstallPluginModal'
import HelpView from './components/HelpView'
import MobileDesktopGrid from './components/MobileDesktopGrid'
import GlobalVinylPlayer from './components/GlobalVinylPlayer'
import WishPoolView from './components/WishPoolView'
import { DesktopWidgetCard, WidgetPickerModal } from './components/DesktopWidgets'
import { widgetMusic } from './widgetMusicStore'

const NAV_ITEMS = [
  { id: 'apps', label: '应用广场', shortLabel: '应用', icon: LayoutGrid },
  { id: 'plugins', label: '插件管理', shortLabel: '插件', icon: Puzzle },
  { id: 'wish', label: 'App 许愿池', shortLabel: '许愿池', icon: Sparkles },
  { id: 'help', label: '帮助与文档', shortLabel: '帮助', icon: HelpCircle },
  { id: 'settings', label: '全局设置', shortLabel: '设置', icon: Settings },
]

const MOBILE_TAB_ITEMS = [
  { id: 'apps', shortLabel: '应用', icon: LayoutGrid },
  { id: 'plugins', shortLabel: '插件', icon: Puzzle },
  { id: 'wish', shortLabel: '许愿池', icon: Sparkles },
  { id: 'help', shortLabel: '帮助', icon: HelpCircle },
  { id: 'settings', shortLabel: '设置', icon: Settings },
]

const CAPABILITY_LABELS = {
  'mobile-web': '手机网页端',
  'lan-access': '局域网直连',
  'theme-sync': '主题同步',
  'scanner': '手机扫码',
  'audio-stream': '流媒体听歌',
  'sync-crawler': '数据刷新',
}

function isLocalClient() {
  const host = window.location.hostname
  return host === '127.0.0.1' || host === 'localhost' || host === '::1'
}

export default function App() {
  const [tab, setTab] = useState('apps')
  const [settingsSub, setSettingsSub] = useState(null) // null | 'connect' | 'appearance' | 'system'
  const [sysInfo, setSysInfo] = useState(null)
  const [settings, setSettings] = useState({
    toolbox_name: '我的工具箱',
    theme: 'light',
    preferred_ip: '',
    auto_open_browser: true,
    show_offline_tools_on_mobile: true,
    wallpaper_ver: '',
    wallpaper_desktop_ver: '',
    wallpaper_mobile_ver: '',
    mobile_layout: [],
    desktop_widgets: [],
    desktop_page_count: 2,
    mobile_icon_size: 54,
    personal_habits: '',
    personal_habits_updated_at: '',
    auto_apply_habits: true,
  })
  const [plugins, setPlugins] = useState([])
  const [busyIds, setBusyIds] = useState({})
  const [globalBusy, setGlobalBusy] = useState(false)
  const [toast, setToast] = useState('')
  const [qrState, setQrState] = useState({ open: false, title: '', subtitle: '', url: '', extraLinks: [] })
  const [logsPlugin, setLogsPlugin] = useState(null)
  const [installOpen, setInstallOpen] = useState(false)
  const [copiedUrl, setCopiedUrl] = useState('')
  const [tunnelBusy, setTunnelBusy] = useState(false)
  const [tunnelProbe, setTunnelProbe] = useState({ status: 'idle', latencyMs: 0, error: '' }) // idle | checking | ready | failed
  const [tunnelRetesting, setTunnelRetesting] = useState(false)
  const [probeDots, setProbeDots] = useState(1) // cycles 1 -> 2 -> 3 while checking
  const tunnelProbeTimerRef = useRef(null)
  const [customIpInput, setCustomIpInput] = useState('')
  const [pinInput, setPinInput] = useState('')
  const [activeAppId, setActiveAppId] = useState(null) // 'musicmg' | 'bookmg' | 'douban' | null
  const [musicSession, setMusicSession] = useState(null) // persistent { url } kept mounted in background!
  const [otherApp, setOtherApp] = useState(null) // { id, name, url, nonce } for non-music foreground app
  const [otherAppReady, setOtherAppReady] = useState(false)
  const musicIframeRef = useRef(null)
  const [wishes, setWishes] = useState([])
  const [agyAvailable, setAgyAvailable] = useState(false)
  const [wishSubTab, setWishSubTab] = useState('wish')
  const [wishExternalAction, setWishExternalAction] = useState(null)
  const [habitsDraft, setHabitsDraft] = useState('')
  const [habitsMeta, setHabitsMeta] = useState('')
  const [habitsBusy, setHabitsBusy] = useState(false)
  const [habitsSaving, setHabitsSaving] = useState(false)
  const [forceRefreshing, setForceRefreshing] = useState(false)
  const [iconBustNonce, setIconBustNonce] = useState('')
  const iconSizeTimerRef = useRef(null)
  const [updatedAppIds, setUpdatedAppIds] = useState(() => {
    try {
      const raw = JSON.parse(localStorage.getItem('appgenie_updated_apps') || '[]')
      return Array.isArray(raw) ? raw : []
    } catch {
      return []
    }
  })
  const markAppUpdated = useCallback((appId) => {
    if (!appId) return
    setUpdatedAppIds((prev) => {
      if (prev.includes(appId)) return prev
      const next = [...prev, appId]
      try { localStorage.setItem('appgenie_updated_apps', JSON.stringify(next)) } catch {}
      return next
    })
  }, [])
  const clearAppUpdated = useCallback((appId) => {
    if (!appId) return
    setUpdatedAppIds((prev) => {
      if (!prev.includes(appId)) return prev
      const next = prev.filter((id) => id !== appId)
      try { localStorage.setItem('appgenie_updated_apps', JSON.stringify(next)) } catch {}
      return next
    })
  }, [])
  const [autostart, setAutostart] = useState({ supported: false, enabled: false })
  const [appSearch, setAppSearch] = useState('')
  const [restoreBusy, setRestoreBusy] = useState(false)
  const [widgetPickerOpen, setWidgetPickerOpen] = useState(false)
  const [widgetEditDesktop, setWidgetEditDesktop] = useState(false)
  const [mobilePage, setMobilePage] = useState(0)
  const knownWishStatusRef = useRef({})
  const [mobileCompact, setMobileCompact] = useState(() => {
    try {
      const saved = localStorage.getItem('myappmg_mobile_compact')
      return saved === null ? true : saved === 'true'
    } catch {
      return true
    }
  })

  const toggleMobileCompact = () => {
    setMobileCompact((prev) => {
      const next = !prev
      try { localStorage.setItem('myappmg_mobile_compact', String(next)) } catch {}
      return next
    })
  }

  const localClient = useMemo(() => isLocalClient(), [])

  const showToast = useCallback((msg) => {
    setToast(msg)
    setTimeout(() => setToast((cur) => (cur === msg ? '' : cur)), 2800)
  }, [])

  const handleForceRefresh = useCallback(async () => {
    if (forceRefreshing) return
    setForceRefreshing(true)
    const bust = api.bumpIconBust()
    setIconBustNonce(bust)
    showToast('正在清除缓存并强制刷新...')
    try {
      if ('caches' in window && typeof window.caches?.keys === 'function') {
        const keys = await window.caches.keys()
        await Promise.all(keys.map((k) => window.caches.delete(k).catch(() => {})))
      }
      if ('serviceWorker' in navigator && typeof navigator.serviceWorker?.getRegistrations === 'function') {
        const regs = await navigator.serviceWorker.getRegistrations()
        await Promise.all(regs.map((r) => r.unregister().catch(() => {})))
      }
    } catch {}
    setTimeout(() => {
      try {
        const u = new URL(window.location.href)
        u.searchParams.set('_r', bust)
        window.location.replace(u.toString())
      } catch {
        window.location.reload()
      }
    }, 180)
  }, [forceRefreshing, showToast])

  const applyTheme = useCallback((theme) => {
    const html = document.documentElement
    const isDark =
      theme === 'dark' ||
      (theme === 'system' && window.matchMedia?.('(prefers-color-scheme: dark)').matches)
    html.classList.toggle('theme-dark', isDark)
    const meta = document.querySelector('meta[name="theme-color"]')
    if (meta) meta.setAttribute('content', isDark ? '#0F1117' : '#F5F2EB')
  }, [])

  const loadAll = useCallback(async () => {
    try {
      const [info, cfg, plug, autoSt] = await Promise.all([
        api.systemInfo(),
        api.getSettings(),
        api.listPlugins(),
        api.getAutostart().catch(() => ({ supported: false, enabled: false })),
      ])
      setSysInfo(info)
      setSettings(cfg)
      setCustomIpInput(cfg.preferred_ip || '')
      setPinInput(cfg.tunnel_pin || '')
      setHabitsDraft(cfg.personal_habits || '')
      setHabitsMeta(cfg.personal_habits_updated_at || '')
      applyTheme(cfg.theme)
      setPlugins(plug.plugins || [])
      setAutostart(autoSt)
    } catch (e) {
      showToast(e.message)
    }
  }, [applyTheme, showToast])

  const loadWishes = useCallback(async () => {
    try {
      const res = await api.listWishes()
      const list = res.wishes || []
      setAgyAvailable(Boolean(res.agy_available))
      // Detect any wish that just transitioned from working -> done!
      for (const w of list) {
        const prev = knownWishStatusRef.current[w.id]
        if (prev && prev !== 'done' && w.status === 'done') {
          markAppUpdated(w.app_id)
          // Refresh plugins immediately so new/updated icon appears with iOS-style update dot
          api.listPlugins().then((p) => setPlugins(p.plugins || [])).catch(() => {})
        }
        knownWishStatusRef.current[w.id] = w.status
      }
      setWishes(list)
    } catch {}
  }, [markAppUpdated])

  useEffect(() => {
    loadAll()
    loadWishes()
    const timer = setInterval(async () => {
      try {
        const plug = await api.listPlugins()
        setPlugins(plug.plugins || [])
      } catch {}
      loadWishes()
    }, 8000)
    return () => clearInterval(timer)
  }, [loadAll, loadWishes])

  const toggleTheme = async () => {
    const next = settings.theme === 'dark' ? 'light' : 'dark'
    setSettings((s) => ({ ...s, theme: next }))
    applyTheme(next)
    try {
      await api.updateSettings({ theme: next })
      const plug = await api.listPlugins()
      setPlugins(plug.plugins || [])
    } catch {}
  }

  const handleToggleService = async (plugin) => {
    setBusyIds((b) => ({ ...b, [plugin.id]: true }))
    try {
      if (plugin.status.running) {
        await api.stopPlugin(plugin.id)
        showToast(`已停止 ${plugin.name}`)
      } else {
        await api.startPlugin(plugin.id)
        showToast(`已启动 ${plugin.name}`)
      }
      const plug = await api.listPlugins()
      setPlugins(plug.plugins || [])
    } catch (e) {
      showToast(e.message)
    } finally {
      setBusyIds((b) => ({ ...b, [plugin.id]: false }))
    }
  }

  const handleRestartService = async (plugin) => {
    setBusyIds((b) => ({ ...b, [plugin.id]: true }))
    try {
      await api.restartPlugin(plugin.id)
      showToast(`已重启 ${plugin.name}`)
      const plug = await api.listPlugins()
      setPlugins(plug.plugins || [])
    } catch (e) {
      showToast(e.message)
    } finally {
      setBusyIds((b) => ({ ...b, [plugin.id]: false }))
    }
  }

  const handleStartAll = async () => {
    setGlobalBusy(true)
    try {
      await api.startAll()
      showToast('已启动全部已启用工具')
      await loadAll()
    } catch (e) {
      showToast(e.message)
    } finally {
      setGlobalBusy(false)
    }
  }

  const handleStopAll = async () => {
    setGlobalBusy(true)
    try {
      await api.stopAll()
      showToast('已停止全部托管服务')
      await loadAll()
    } catch (e) {
      showToast(e.message)
    } finally {
      setGlobalBusy(false)
    }
  }

  const getOpenUrl = (plugin) => {
    if (localClient) return plugin.urls.local_url
    const mPath = plugin.server.mobile_path || '/'
    return `/go/${plugin.id}?theme=${encodeURIComponent(settings.theme)}&path=${encodeURIComponent(mPath)}&embed=1&toolbox=%2Ftb-home`
  }

  const openPlugin = async (plugin) => {
    clearAppUpdated(plugin.id)
    if (localClient) {
      setBusyIds((b) => ({ ...b, [plugin.id]: true }))
      try {
        await api.openWindow(plugin.id)
        const plug = await api.listPlugins()
        setPlugins(plug.plugins || [])
      } catch (e) {
        showToast(e.message)
      } finally {
        setBusyIds((b) => ({ ...b, [plugin.id]: false }))
      }
      return
    }
    if (!plugin.status.running) {
      setBusyIds((b) => ({ ...b, [plugin.id]: true }))
      try {
        await api.startPlugin(plugin.id)
        // Refresh list in background without blocking app open
        api.listPlugins().then((plug) => setPlugins(plug.plugins || [])).catch(() => {})
      } catch (e) {
        showToast(e.message)
        setBusyIds((b) => ({ ...b, [plugin.id]: false }))
        return
      } finally {
        setBusyIds((b) => ({ ...b, [plugin.id]: false }))
      }
    }
    const url = getOpenUrl(plugin)
    if (plugin.id === 'musicmg') {
      // Seamless zero-pause handoff from Home Screen Music Widget -> MusicMG player!
      // Keep widgetMusic playing until MusicMG's own <audio> actually starts playing (prevents iOS autoplay pause).
      let handoff = null
      if (widgetMusic.currentTrack) {
        const wst = widgetMusic.getState()
        handoff = {
          id: widgetMusic.currentTrack.id,
          time: Math.max(0, Number(wst.currentTime || 0)),
          playing: Boolean(wst.playing),
        }
      }

      // Reuse the live mounted MusicMG iframe so playback NEVER stops or reloads!
      if (!musicSession) {
        let targetUrl = url
        if (handoff) {
          targetUrl += `&autoplay_track=${encodeURIComponent(handoff.id)}&seek=${encodeURIComponent(handoff.time.toFixed(1))}&autoplay=${handoff.playing ? '1' : '0'}`
        }
        setMusicSession({ url: targetUrl })
      } else {
        // Reusing kept-alive MusicMG iframe: switch active proxy cookie back to musicmg without reloading!
        fetch('/tb-api/active-app/musicmg', { method: 'POST', credentials: 'same-origin' }).catch(() => {})
        if (handoff) {
          try {
            musicIframeRef.current?.contentWindow?.__MUSICMG_LIVE__?.handoffTrack?.(
              handoff.id,
              handoff.time,
              handoff.playing
            )
          } catch {}
        }
      }
      setOtherApp(null)
      setActiveAppId('musicmg')
    } else {
      // Keep musicSession alive in background while opening BookMG / Douban / Wish Apps in foreground!
      setOtherAppReady(false)
      setOtherApp({ id: plugin.id, name: plugin.short_name || plugin.name, url, nonce: Date.now() })
      setActiveAppId(plugin.id)
    }
  }

  useEffect(() => {
    window.__MYAPPMG_SHELL__ = {
      closeApp: () => {
        setOtherApp(null)
        setActiveAppId(null)
      },
      openPluginById: (id) => {
        const target = plugins.find((p) => p.id === id)
        if (target) void openPlugin(target)
      },
    }
    return () => {
      delete window.__MYAPPMG_SHELL__
    }
  }, [plugins, settings.theme, localClient, musicSession])

  const stopTunnelProbeLoop = useCallback(() => {
    if (tunnelProbeTimerRef.current) {
      clearTimeout(tunnelProbeTimerRef.current)
      tunnelProbeTimerRef.current = null
    }
  }, [])

  const runTunnelProbeLoop = useCallback(async (attempt = 0) => {
    stopTunnelProbeLoop()
    setTunnelProbe((p) =>
      p.status === 'ready'
        ? p
        : { status: 'checking', latencyMs: 0, error: p.error || '正在验证公网连通性...' }
    )
    try {
      const res = await api.probeTunnel()
      if (!res.running) {
        setTunnelProbe({ status: 'idle', latencyMs: 0, error: '' })
        return
      }
      if (res.ready) {
        setTunnelProbe({ status: 'ready', latencyMs: res.latency_ms || 0, error: '' })
        return
      }
      if (attempt < 45) {
        setTunnelProbe({ status: 'checking', latencyMs: 0, error: res.error || '正在等待域名生效...' })
        tunnelProbeTimerRef.current = setTimeout(() => {
          void runTunnelProbeLoop(attempt + 1)
        }, 2000)
      } else {
        setTunnelProbe({ status: 'failed', latencyMs: 0, error: res.error || '隧道暂时无法连通，建议点「换一个新隧道」重试' })
      }
    } catch {
      if (attempt < 15) {
        tunnelProbeTimerRef.current = setTimeout(() => {
          void runTunnelProbeLoop(attempt + 1)
        }, 2000)
      } else {
        setTunnelProbe({ status: 'failed', latencyMs: 0, error: '探测失败，请检查网络或重建隧道' })
      }
    }
  }, [stopTunnelProbeLoop])

  useEffect(() => {
    if (tunnelProbe.status !== 'checking') return
    const iv = setInterval(() => {
      setProbeDots((d) => (d >= 3 ? 1 : d + 1))
    }, 500)
    return () => clearInterval(iv)
  }, [tunnelProbe.status])

  const handleManualRetestTunnel = async () => {
    if (tunnelRetesting) return
    setTunnelRetesting(true)
    const minSpin = new Promise((resolve) => setTimeout(resolve, 650))
    try {
      await Promise.all([runTunnelProbeLoop(0), minSpin])
    } finally {
      setTunnelRetesting(false)
    }
  }

  useEffect(() => {
    if (tab === 'settings' && settingsSub === 'connect' && sysInfo?.tunnel_enabled) {
      void runTunnelProbeLoop(0)
    } else if (!sysInfo?.tunnel_enabled) {
      stopTunnelProbeLoop()
      setTunnelProbe({ status: 'idle', latencyMs: 0, error: '' })
    }
    return () => stopTunnelProbeLoop()
  }, [tab, settingsSub, sysInfo?.tunnel_enabled, sysInfo?.toolbox_tunnel_url, runTunnelProbeLoop, stopTunnelProbeLoop])

  const handleToggleTunnel = async () => {
    setTunnelBusy(true)
    stopTunnelProbeLoop()
    try {
      if (sysInfo?.tunnel_enabled) {
        if (window.location.hostname.endsWith('.trycloudflare.com')) {
          if (!window.confirm('你当前正在通过穿透隧道访问，关闭隧道后当前页面会立刻断开，确定关闭吗？')) return
        }
        await api.disableTunnel()
        setTunnelProbe({ status: 'idle', latencyMs: 0, error: '' })
        showToast('已关闭手机穿透隧道')
      } else {
        showToast('正在申请 Cloudflare HTTPS 隧道...')
        await api.enableTunnel()
        setTunnelProbe({ status: 'checking', latencyMs: 0, error: '正在验证公网连通性...' })
        showToast('隧道已创建，正在自动测通，请稍候几秒...')
      }
      await loadAll()
    } catch (e) {
      showToast(e.message)
    } finally {
      setTunnelBusy(false)
    }
  }

  const handleRestartTunnel = async () => {
    setTunnelBusy(true)
    stopTunnelProbeLoop()
    try {
      if (window.location.hostname.endsWith('.trycloudflare.com')) {
        if (!window.confirm('重建隧道会生成全新地址，当前页面会断开，确定继续吗？')) return
      }
      showToast('正在关闭旧隧道并申请全新 HTTPS 地址...')
      await api.restartTunnel()
      setTunnelProbe({ status: 'checking', latencyMs: 0, error: '正在验证新隧道连通性...' })
      await loadAll()
    } catch (e) {
      showToast(e.message)
    } finally {
      setTunnelBusy(false)
    }
  }

  const copyText = async (text) => {
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text
      document.body.appendChild(ta)
      ta.select()
      document.execCommand('copy')
      document.body.removeChild(ta)
    }
    setCopiedUrl(text)
    setTimeout(() => setCopiedUrl(''), 1800)
  }

  const [isMobileViewport, setIsMobileViewport] = useState(() => window.innerWidth < 768)
  useEffect(() => {
    const onResize = () => setIsMobileViewport(window.innerWidth < 768)
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])

  const handleUploadWallpaper = async (file, scope = 'mobile') => {
    if (!file) return
    if (!file.type.startsWith('image/')) {
      showToast('请选择图片文件（JPG / PNG / WebP）')
      return
    }
    const reader = new FileReader()
    reader.onload = async () => {
      try {
        const res = await api.uploadWallpaper(String(reader.result || ''), scope)
        setSettings((s) => ({
          ...s,
          wallpaper_desktop_ver: res.wallpaper_desktop_ver ?? s.wallpaper_desktop_ver,
          wallpaper_mobile_ver: res.wallpaper_mobile_ver ?? s.wallpaper_mobile_ver,
          wallpaper_ver: scope === 'mobile' ? res.wallpaper_ver : s.wallpaper_ver,
        }))
        showToast(scope === 'desktop' ? '电脑端壁纸已更新！' : '手机端壁纸已更新！')
      } catch (e) {
        showToast(e.message)
      }
    }
    reader.readAsDataURL(file)
  }

  const handleClearWallpaper = async (scope = 'mobile') => {
    try {
      const res = await api.clearWallpaper(scope)
      setSettings((s) => ({
        ...s,
        wallpaper_desktop_ver: res.wallpaper_desktop_ver ?? '',
        wallpaper_mobile_ver: res.wallpaper_mobile_ver ?? '',
        wallpaper_ver: scope === 'mobile' ? '' : s.wallpaper_ver,
      }))
      showToast(scope === 'desktop' ? '已恢复电脑端默认背景' : '已恢复手机端默认背景')
    } catch (e) {
      showToast(e.message)
    }
  }

  const handleSaveMobileLayout = async (nextLayout) => {
    const syncedWidgets = nextLayout
      .filter((it) => it.type === 'widget')
      .map((it) => ({
        id: it.id,
        type: it.widgetType || it.type,
        widgetType: it.widgetType || it.type,
        app_id: it.app_id || '',
        size: it.size || '1x4',
        page: Number(it.page || 0),
      }))
    setSettings((s) => ({ ...s, mobile_layout: nextLayout, desktop_widgets: syncedWidgets }))
    try {
      await api.updateSettings({ mobile_layout: nextLayout, desktop_widgets: syncedWidgets })
    } catch {}
  }

  const handleSaveWidgets = async (nextWidgets) => {
    setSettings((s) => ({ ...s, desktop_widgets: nextWidgets }))
    try {
      await api.updateSettings({ desktop_widgets: nextWidgets })
    } catch {}
  }

  const handleAddWidget = (widgetObj) => {
    const unifiedEntry = {
      type: 'widget',
      id: widgetObj.id,
      widgetType: widgetObj.type,
      app_id: widgetObj.app_id || '',
      size: widgetObj.size || '1x4',
      page: Number(widgetObj.page || 0),
    }
    const nextLayout = [...(settings.mobile_layout || []), unifiedEntry]
    const nextWidgets = [...(settings.desktop_widgets || []), widgetObj]
    setSettings((s) => ({ ...s, mobile_layout: nextLayout, desktop_widgets: nextWidgets }))
    api.updateSettings({ mobile_layout: nextLayout, desktop_widgets: nextWidgets }).catch(() => {})
    showToast('已添加桌面小组件！')
  }

  const handleRemoveWidget = (widgetId) => {
    const nextWidgets = (settings.desktop_widgets || []).filter((w) => w.id !== widgetId)
    const nextLayout = (settings.mobile_layout || []).filter((it) => !(it.type === 'widget' && it.id === widgetId))
    setSettings((s) => ({ ...s, mobile_layout: nextLayout, desktop_widgets: nextWidgets }))
    api.updateSettings({ mobile_layout: nextLayout, desktop_widgets: nextWidgets }).catch(() => {})
  }

  const handleResizeWidget = (widgetId, nextSize) => {
    const nextWidgets = (settings.desktop_widgets || []).map((w) => (w.id === widgetId ? { ...w, size: nextSize } : w))
    const nextLayout = (settings.mobile_layout || []).map((it) =>
      it.type === 'widget' && it.id === widgetId ? { ...it, size: nextSize } : it
    )
    setSettings((s) => ({ ...s, mobile_layout: nextLayout, desktop_widgets: nextWidgets }))
    api.updateSettings({ mobile_layout: nextLayout, desktop_widgets: nextWidgets }).catch(() => {})
  }

  const handleMoveWidgetPage = (widgetId, pageIdx) => {
    const nextWidgets = (settings.desktop_widgets || []).map((w) => (w.id === widgetId ? { ...w, page: pageIdx } : w))
    const nextLayout = (settings.mobile_layout || []).map((it) =>
      it.type === 'widget' && it.id === widgetId ? { ...it, page: pageIdx } : it
    )
    setSettings((s) => ({ ...s, mobile_layout: nextLayout, desktop_widgets: nextWidgets }))
    api.updateSettings({ mobile_layout: nextLayout, desktop_widgets: nextWidgets }).catch(() => {})
  }

  const handleAddDesktopPage = async () => {
    const cur = Math.max(2, Number(settings.desktop_page_count || 2))
    const next = Math.min(8, cur + 1)
    setSettings((s) => ({ ...s, desktop_page_count: next }))
    try {
      await api.updateSettings({ desktop_page_count: next })
    } catch {}
    showToast(`已新增第 ${next} 屏桌面`)
  }

  const handleRemoveLastDesktopPage = async () => {
    const cur = Math.max(2, Number(settings.desktop_page_count || 2))
    const next = Math.max(2, cur - 1)
    setSettings((s) => ({ ...s, desktop_page_count: next }))
    try {
      await api.updateSettings({ desktop_page_count: next })
    } catch {}
  }

  const handleMobileIconSizeChange = useCallback((nextSize) => {
    const clamped = Math.max(42, Math.min(72, Number(nextSize) || 54))
    setSettings((s) => ({ ...s, mobile_icon_size: clamped }))
    if (iconSizeTimerRef.current) clearTimeout(iconSizeTimerRef.current)
    iconSizeTimerRef.current = setTimeout(() => {
      api.updateSettings({ mobile_icon_size: clamped }).catch(() => {})
    }, 250)
  }, [])

  const ensureWishForPlugin = useCallback(async (plugin) => {
    const existing = wishes.find((w) => w.app_id === plugin.id)
    if (existing) return existing
    const res = await api.ensureWishForPlugin(plugin.id)
    await loadWishes()
    return res.wish
  }, [wishes, loadWishes])

  const handleOpenWishAction = useCallback(async (plugin, type) => {
    try {
      const wish = await ensureWishForPlugin(plugin)
      setWishSubTab('iterate')
      setWishExternalAction({ wishId: wish.id, appId: plugin.id, wish, type, nonce: Date.now() })
      setTab('wish')
    } catch (e) {
      showToast(e.message)
    }
  }, [ensureWishForPlugin, showToast])

  const activeScope = isMobileViewport ? 'mobile' : 'desktop'
  const activeWallpaperVer = isMobileViewport
    ? (settings.wallpaper_mobile_ver || settings.wallpaper_ver || '')
    : (settings.wallpaper_desktop_ver || '')
  const hasWallpaper = Boolean(activeWallpaperVer)
  const wallpaperStyle = hasWallpaper
    ? {
        backgroundImage: `linear-gradient(to bottom, rgba(15,17,23,0.12), rgba(15,17,23,0.22)), url(${api.wallpaperUrl(activeWallpaperVer, activeScope)})`,
        backgroundSize: 'cover',
        backgroundPosition: 'center',
        backgroundAttachment: 'fixed',
      }
    : undefined

  // Readable frosted sheet wrapper when wallpaper is active on non-desktop-icon pages
  const useFrostedSheet = hasWallpaper && !(isMobileViewport && tab === 'apps' && mobileCompact)

  const runningCount = plugins.filter((p) => p.status?.running).length
  const enabledCount = plugins.filter((p) => p.enabled).length
  const visibleEnabledPlugins = useMemo(() => {
    const enabled = plugins.filter((p) => p.enabled)
    const q = appSearch.trim().toLowerCase()
    if (!q) return enabled
    return enabled.filter(
      (p) =>
        (p.name || '').toLowerCase().includes(q) ||
        (p.short_name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.id || '').toLowerCase().includes(q)
    )
  }, [plugins, appSearch])

  return (
    <div className="min-h-screen flex flex-col md:flex-row" style={wallpaperStyle}>
      {/* Desktop Left Sidebar (Glassmorphism) */}
      <aside
        className={`hidden md:flex md:flex-col w-60 shrink-0 border-r md:fixed md:top-0 md:left-0 md:bottom-0 md:z-30 overflow-y-auto ${
          hasWallpaper ? 'ui-glass-bar' : ''
        }`}
        style={hasWallpaper ? undefined : { backgroundColor: 'var(--surface)', borderColor: 'var(--border)' }}
      >
        <div className="p-5 flex items-center gap-3 border-b" style={{ borderColor: 'var(--border)' }}>
          <div
            className="w-10 h-10 rounded-2xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
          >
            <Wrench size={20} />
          </div>
          <div className="min-w-0">
            <div className="font-bold text-base truncate">{settings.toolbox_name}</div>
            <div className="text-xs flex items-center gap-1.5" style={{ color: 'var(--ink-secondary)' }}>
              <span className="inline-block w-2 h-2 rounded-full" style={{ backgroundColor: 'var(--success)' }} />
              {runningCount} / {enabledCount} 运行中
            </div>
          </div>
        </div>

        <nav className="flex-1 p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon
            const active = tab === item.id
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id)
                  if (item.id === 'settings') setSettingsSub(null)
                }}
                className="w-full flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-sm font-medium transition cursor-pointer"
                style={{
                  backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  color: active ? 'var(--accent)' : 'var(--ink-secondary)',
                }}
              >
                <Icon size={18} />
                <span>{item.label}</span>
              </button>
            )
          })}
        </nav>

        <div className="p-3 border-t space-y-2" style={{ borderColor: 'var(--border)' }}>
          {sysInfo && (
            <button
              onClick={() =>
                setQrState({
                  open: true,
                  title: `${settings.toolbox_name} · 手机入口`,
                  subtitle: sysInfo.tunnel_enabled
                    ? 'HTTPS 穿透隧道已开启，手机扫码即可秒开'
                    : sysInfo.is_hyperv_nat
                    ? '检测到 Hyper-V 内网 IP，建议去「手机连接」开启穿透隧道'
                    : '手机扫码即可统一管理与访问全部工具',
                  url: sysInfo.toolbox_mobile_url || sysInfo.toolbox_lan_url,
                  extraLinks: [],
                })
              }
              className="w-full ui-subtle rounded-xl px-3 py-2 flex items-center gap-2 text-xs cursor-pointer hover:opacity-90"
            >
              <QrCode size={15} style={{ color: 'var(--accent)' }} />
              <div className="text-left min-w-0 flex-1">
                <div className="font-medium truncate">
                  {sysInfo.tunnel_enabled ? '手机扫码入口 (HTTPS)' : '手机扫码入口'}
                </div>
                <div className="font-mono text-[11px] truncate" style={{ color: 'var(--ink-secondary)' }}>
                  {sysInfo.tunnel_enabled ? '穿透隧道在线' : `${sysInfo.preferred_ip}:${sysInfo.port}`}
                </div>
              </div>
            </button>
          )}
          <button
            onClick={handleForceRefresh}
            disabled={forceRefreshing}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-60"
            style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
            title="清除图标与页面缓存并重新加载"
          >
            <span className="inline-flex items-center gap-2">
              <RotateCw size={14} className={forceRefreshing ? 'animate-spin' : ''} />
              {forceRefreshing ? '正在刷新...' : '强制刷新'}
            </span>
            <span style={{ color: 'var(--ink-muted)' }}>清缓存</span>
          </button>
          <button
            onClick={toggleTheme}
            className="w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-medium cursor-pointer"
            style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
          >
            <span className="inline-flex items-center gap-2">
              {settings.theme === 'dark' ? <Moon size={15} /> : <Sun size={15} />}
              {settings.theme === 'dark' ? '深邃暗色' : '暖纸亮色'}
            </span>
            <span style={{ color: 'var(--ink-muted)' }}>切换</span>
          </button>
        </div>
      </aside>

      {/* Main Content (mobile top header moved into Settings to maximize full-screen Home area) */}
      <main className="flex-1 min-w-0 md:ml-60 pb-20 md:pb-8">
        <div
          className={`max-w-6xl mx-auto ${
            isMobileViewport && tab === 'apps' && mobileCompact
              ? 'px-3 pb-2'
              : 'px-4 md:px-8 pb-4 md:py-7'
          }`}
          style={
            isMobileViewport
              ? { paddingTop: 'max(46px, calc(env(safe-area-inset-top, 0px) + 6px))' }
              : undefined
          }
        >
          <div className={useFrostedSheet ? 'ui-glass-sheet p-4 md:p-6' : ''}>
          {tab === 'apps' && (
            <div className={isMobileViewport && mobileCompact ? 'space-y-2' : 'space-y-6'}>
              {/* Top Hero / Quick Control (hidden on mobile compact desktop to give full screen to wallpaper & widgets) */}
              <div className={`${mobileCompact ? 'hidden md:flex' : 'flex'} flex-col sm:flex-row sm:items-center justify-between gap-3`}>
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h1
                      className="text-xl md:text-2xl font-bold m-0"
                      style={
                        isMobileViewport && mobileCompact && hasWallpaper
                          ? { color: '#FFFFFF', textShadow: '0 1px 6px rgba(0,0,0,0.65)' }
                          : undefined
                      }
                    >
                      应用广场
                    </h1>
                    <p className="hidden sm:block text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
                      像手机桌面一样统一启停与访问所有自建工具，支持电脑与局域网手机无缝使用
                    </p>
                  </div>
                  {/* Mobile Compact Shortcut Mode Toggle */}
                  <button
                    onClick={toggleMobileCompact}
                    className="md:hidden px-3 py-1.5 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                    style={{
                      backgroundColor: mobileCompact ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                      color: mobileCompact ? 'var(--accent)' : 'var(--ink-secondary)',
                      border: '1px solid var(--border)',
                    }}
                  >
                    {mobileCompact ? <><ListFilter size={13} /> 卡片管理</> : <><Grid3x3 size={13} /> 简洁模式</>}
                  </button>
                </div>
                <div className={`${mobileCompact ? 'hidden md:flex' : 'flex'} flex-wrap items-center gap-2`}>
                  <button
                    onClick={handleStartAll}
                    disabled={globalBusy}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                  >
                    <Play size={14} /> 全部启动
                  </button>
                  <button
                    onClick={handleStopAll}
                    disabled={globalBusy}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border-strong)', color: 'var(--ink)' }}
                  >
                    <Square size={13} /> 全部停止
                  </button>
                  <button
                    onClick={() => setWidgetPickerOpen(true)}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                  >
                    <Plus size={14} /> 小组件
                  </button>
                  <button
                    onClick={() => setInstallOpen(true)}
                    className="px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                  >
                    <Plus size={14} /> 安装工具
                  </button>
                </div>
              </div>

              {/* Optional Quick Search when 4+ tools exist (hidden on mobile compact home to keep pure desktop) */}
              {enabledCount >= 4 && (
                <div className={`${mobileCompact ? 'hidden md:flex' : 'flex'} ui-input items-center gap-2 py-1.5 px-3 max-w-xs`}>
                  <Search size={14} className="shrink-0" style={{ color: 'var(--ink-muted)' }} />
                  <input
                    className="flex-1 bg-transparent border-0 outline-none text-xs min-w-0"
                    style={{ color: 'var(--ink)' }}
                    placeholder={`搜索 ${enabledCount} 个工具...`}
                    value={appSearch}
                    onChange={(e) => setAppSearch(e.target.value)}
                  />
                </div>
              )}

              {/* Desktop / Card-Mode Widgets Strip */}
              {(settings.desktop_widgets || []).length > 0 && (
                <div className={`${mobileCompact ? 'hidden md:block' : 'block'} space-y-2`}>
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold" style={{ color: 'var(--ink-secondary)' }}>
                      我的小组件（{(settings.desktop_widgets || []).length}）
                    </span>
                    <button
                      type="button"
                      onClick={() => setWidgetEditDesktop((v) => !v)}
                      className="text-xs px-2 py-0.5 rounded-lg cursor-pointer"
                      style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                    >
                      {widgetEditDesktop ? '完成' : '管理小组件'}
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3 auto-rows-[160px]">
                    {(settings.desktop_widgets || []).map((w) => (
                      <DesktopWidgetCard
                        key={w.id}
                        widget={w}
                        plugins={plugins}
                        editMode={widgetEditDesktop}
                        totalPages={1}
                        hasWallpaper={hasWallpaper}
                        onRemove={handleRemoveWidget}
                        onResize={handleResizeWidget}
                        onMovePage={handleMoveWidgetPage}
                        onOpenPlugin={openPlugin}
                        onStartPlugin={handleToggleService}
                      />
                    ))}
                  </div>
                </div>
              )}

              {/* Mobile Frameless Multi-Screen 4-Col iOS Desktop (Swipeable pages + Mixed Widgets/Icons + Drag-sort + Folders) */}
              {mobileCompact && (
                <MobileDesktopGrid
                  plugins={visibleEnabledPlugins}
                  savedLayout={settings.mobile_layout}
                  legacyWidgets={settings.desktop_widgets || []}
                  onSaveLayout={handleSaveMobileLayout}
                  onOpenPlugin={openPlugin}
                  onStartPlugin={handleToggleService}
                  busyIds={busyIds}
                  hasWallpaper={hasWallpaper}
                  pageCount={settings.desktop_page_count || 2}
                  onAddPage={handleAddDesktopPage}
                  onRemoveLastPage={handleRemoveLastDesktopPage}
                  onOpenWidgetPicker={(pIdx) => {
                    if (typeof pIdx === 'number') setMobilePage(pIdx)
                    setWidgetPickerOpen(true)
                  }}
                  activePage={mobilePage}
                  onActivePageChange={setMobilePage}
                  updatedAppIds={updatedAppIds}
                  iconSize={settings.mobile_icon_size || 54}
                  onIconSizeChange={handleMobileIconSizeChange}
                />
              )}

              {/* Quick KPI strip */}
              <div className={`${mobileCompact ? 'hidden md:grid' : 'grid'} grid-cols-2 md:grid-cols-4 gap-3`}>
                <div className="ui-card p-3.5">
                  <div className="text-xs" style={{ color: 'var(--ink-secondary)' }}>已装工具</div>
                  <div className="text-xl font-bold mt-1">{plugins.length}</div>
                </div>
                <div className="ui-card p-3.5">
                  <div className="text-xs" style={{ color: 'var(--ink-secondary)' }}>在线服务</div>
                  <div className="text-xl font-bold mt-1" style={{ color: 'var(--success)' }}>{runningCount}</div>
                </div>
                <div className="ui-card p-3.5">
                  <div className="text-xs" style={{ color: 'var(--ink-secondary)' }}>局域网地址</div>
                  <div className="text-sm font-mono font-semibold mt-1.5 truncate">
                    {sysInfo?.preferred_ip || '—'}:{sysInfo?.port || 9000}
                  </div>
                </div>
                <div className="ui-card p-3.5">
                  <div className="text-xs" style={{ color: 'var(--ink-secondary)' }}>当前访问端</div>
                  <div className="text-sm font-semibold mt-1.5">
                    {localClient ? '电脑本地端' : '局域网移动/远程端'}
                  </div>
                </div>
              </div>

              {/* Tool Cards Grid */}
              <div className={`${mobileCompact ? 'hidden md:grid' : 'grid'} grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4`}>
                {visibleEnabledPlugins.map((p) => {
                  const running = p.status?.running
                  const busy = !!busyIds[p.id]
                  const statusLabel = busy
                    ? '处理中...'
                    : p.status?.state === 'running'
                    ? '运行中'
                    : p.status?.state === 'external'
                    ? '外部运行中'
                    : p.status?.state === 'starting'
                    ? '启动中'
                    : '未启动'
                  const statusColor = running ? 'var(--success)' : 'var(--ink-muted)'

                  return (
                    <div
                      key={p.id}
                      className="ui-card p-4 md:p-5 flex flex-col justify-between gap-4 transition hover:translate-y-[-1px]"
                    >
                      <div>
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            <ToolIcon pluginId={p.id} name={p.icon} color={p.accent_color} size={24} offline={!running} iconVer={[p.icon_ver, iconBustNonce].filter(Boolean).join('_')} />
                            <div className="min-w-0">
                              <div className="font-bold text-base truncate flex items-center gap-1.5">
                                {updatedAppIds.includes(p.id) && (
                                  <span
                                    className="inline-block w-2 h-2 rounded-full shrink-0"
                                    style={{ backgroundColor: '#007AFF', boxShadow: '0 0 0 2px rgba(0,122,255,0.22)' }}
                                    title="最近已更新"
                                  />
                                )}
                                <span className="truncate">{p.name}</span>
                              </div>
                              <div className="text-xs flex items-center gap-1.5 mt-0.5" style={{ color: statusColor }}>
                                <span
                                  className="inline-block w-2 h-2 rounded-full"
                                  style={{ backgroundColor: statusColor }}
                                />
                                <span>{statusLabel}</span>
                                <span style={{ color: 'var(--ink-muted)' }}>· :{p.server.port}</span>
                              </div>
                            </div>
                          </div>

                          {/* Power switch */}
                          <button
                            onClick={() => handleToggleService(p)}
                            disabled={busy || !p.enabled}
                            title={running ? '停止服务' : '开启服务'}
                            className="px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer shrink-0 transition"
                            style={{
                              backgroundColor: running ? 'var(--success-soft)' : 'var(--surface-subtle)',
                              color: running ? 'var(--success)' : 'var(--ink-secondary)',
                              border: `1px solid ${running ? 'var(--success)' : 'var(--border)'}`,
                            }}
                          >
                            <Power size={13} />
                            {running ? '已开' : '开启'}
                          </button>
                        </div>

                        <p
                          className="text-xs leading-relaxed mt-3 mb-0 line-clamp-2"
                          style={{ color: 'var(--ink-secondary)' }}
                        >
                          {p.description || '暂无简介'}
                        </p>

                        <div className="flex flex-wrap gap-1.5 mt-3">
                          {(p.capabilities || []).slice(0, 4).map((cap) => (
                            <span
                              key={cap}
                              className="px-2 py-0.5 rounded-md text-[11px]"
                              style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                            >
                              {CAPABILITY_LABELS[cap] || cap}
                            </span>
                          ))}
                          {p.data_size_bytes > 0 && (
                            <span
                              className="px-2 py-0.5 rounded-md text-[11px] inline-flex items-center gap-1"
                              style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                            >
                              <HardDrive size={10} /> {p.data_size_human}
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="pt-3 border-t flex items-center gap-2" style={{ borderColor: 'var(--border)' }}>
                        <button
                          onClick={() => openPlugin(p)}
                          disabled={busy || !p.enabled}
                          className="flex-1 py-2 px-3 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition"
                          style={{
                            backgroundColor: running ? p.accent_color : 'var(--surface-subtle)',
                            color: running ? '#fff' : 'var(--ink)',
                          }}
                        >
                          <ExternalLink size={14} />
                          {running ? '打开应用' : '启动并打开'}
                        </button>

                        <button
                          onClick={() =>
                            setQrState({
                              open: true,
                              title: `${p.name} · 手机访问`,
                              subtitle: running
                                ? (p.urls.tunnel_url ? 'HTTPS 隧道已就绪，扫码即用' : '服务已就绪，扫码即用')
                                : '提示：请先开启该工具服务',
                              url: p.urls.mobile_url || p.urls.lan_url,
                              extraLinks: p.urls.extra_links || [],
                            })
                          }
                          className="p-2 rounded-xl cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                          title="手机访问二维码"
                        >
                          <QrCode size={16} />
                        </button>

                        <button
                          onClick={() => setLogsPlugin(p)}
                          className="p-2 rounded-xl cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                          title="查看运行日志"
                        >
                          <Terminal size={16} />
                        </button>

                        {running && p.status.managed && (
                          <button
                            onClick={() => handleRestartService(p)}
                            disabled={busy}
                            className="p-2 rounded-xl cursor-pointer"
                            style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                            title="重启服务"
                          >
                            <RotateCw size={15} className={busy ? 'animate-spin' : ''} />
                          </button>
                        )}
                      </div>
                    </div>
                  )
                })}
              </div>
            </div>
          )}

          {tab === 'plugins' && (
            <div className="space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h1 className="text-xl md:text-2xl font-bold m-0">插件与工具管理</h1>
                  <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
                    统一启停全部工具服务，支持扫描目录或上传 ZIP 包一键装入新工具
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <button
                    onClick={handleStartAll}
                    disabled={globalBusy}
                    className="px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: 'var(--success-soft)', color: 'var(--success)' }}
                  >
                    <Play size={13} /> 全部启动
                  </button>
                  <button
                    onClick={handleStopAll}
                    disabled={globalBusy}
                    className="px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer"
                    style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                  >
                    <Square size={12} /> 全部停止
                  </button>
                  <button
                    onClick={() => setInstallOpen(true)}
                    className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                  >
                    <Plus size={15} /> 安装新工具
                  </button>
                </div>
              </div>

              <div className="space-y-3">
                {plugins.map((p) => {
                  const isWishApp = p.category === 'wish'
                  const linkedWish = isWishApp ? wishes.find((w) => w.app_id === p.id) : null
                  const wishWorking = Boolean(linkedWish && ['generating', 'validating', 'deploying'].includes(linkedWish.status))
                  const wishFailed = linkedWish?.status === 'failed'
                  const hasWidget = Boolean(p.widget)
                  return (
                  <div key={p.id} className="ui-card p-4 md:p-5 space-y-3">
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5 min-w-0">
                        <ToolIcon pluginId={p.id} name={p.icon} color={p.accent_color} size={22} offline={!p.status?.running} iconVer={[p.icon_ver, iconBustNonce].filter(Boolean).join('_')} />
                        <div className="min-w-0 space-y-1">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-bold text-sm">{p.name}</span>
                            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md" style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}>
                              {p.id} · v{linkedWish?.version || p.version}
                            </span>
                            {isWishApp && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full inline-flex items-center gap-0.5" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                                <Sparkles size={10} /> 许愿池
                              </span>
                            )}
                            {wishWorking && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full inline-flex items-center gap-1" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                                <Loader2 size={10} className="animate-spin" /> {linkedWish?.status_text || 'AI 执行中'}
                              </span>
                            )}
                            {wishFailed && (
                              <span className="text-[10px] px-1.5 py-0.5 rounded-full" style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}>
                                上次任务中断/失败
                              </span>
                            )}
                          </div>
                          <div className="text-xs font-mono truncate" style={{ color: 'var(--ink-secondary)' }}>
                            {p.project_dir}
                          </div>
                          <div className="text-xs flex flex-wrap gap-3" style={{ color: 'var(--ink-muted)' }}>
                            <span>数据占用：{p.data_size_human}</span>
                            <span>端口：{p.server.port}</span>
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2.5 text-xs">
                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)' }}>
                          <span>端口</span>
                          <input
                            type="number"
                            className="w-16 bg-transparent font-mono font-semibold outline-none text-right"
                            defaultValue={p.server.port}
                            onBlur={async (e) => {
                              const val = Number(e.target.value)
                              if (val && val !== p.server.port) {
                                await api.updatePlugin(p.id, { port: val })
                                showToast(`已更新 ${p.name} 端口为 ${val}（重启生效）`)
                                loadAll()
                              }
                            }}
                          />
                        </label>

                        <label className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)' }}>
                          <input
                            type="checkbox"
                            checked={p.auto_start}
                            onChange={async (e) => {
                              await api.updatePlugin(p.id, { auto_start: e.target.checked })
                              loadAll()
                            }}
                          />
                          <span>随工具箱自启</span>
                        </label>

                        <label
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)' }}
                          title="取消勾选后，该工具将从应用广场/手机桌面隐藏，且不会被「全部启动」拉起"
                        >
                          <input
                            type="checkbox"
                            checked={p.enabled}
                            onChange={async (e) => {
                              await api.updatePlugin(p.id, { enabled: e.target.checked })
                              showToast(e.target.checked ? `已在桌面显示 ${p.name}` : `已从桌面隐藏 ${p.name}（不会随全部启动拉起）`)
                              loadAll()
                            }}
                          />
                          <span>在桌面显示</span>
                        </label>

                        {localClient && (
                          <button
                            onClick={() => api.openFolder(p.id, 'data').catch((e) => showToast(e.message))}
                            className="px-2.5 py-1.5 rounded-lg inline-flex items-center gap-1 cursor-pointer"
                            style={{ backgroundColor: 'var(--surface-subtle)' }}
                            title="打开数据目录"
                          >
                            <FolderOpen size={13} /> 数据目录
                          </button>
                        )}

                        <button
                          onClick={async () => {
                            if (!window.confirm(`确定从工具箱移除「${p.name}」吗？（不会删除电脑上的项目与数据文件）`)) return
                            await api.uninstallPlugin(p.id)
                            showToast(`已移除 ${p.name}`)
                            loadAll()
                          }}
                          className="p-2 rounded-lg cursor-pointer"
                          style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                          title="从工具箱卸载（保留原文件）"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>

                    {/* Full WishPool action bar ONLY for WishPool-origin apps */}
                    {isWishApp && (
                      <div className="pt-3 border-t flex flex-wrap items-center gap-2 text-xs" style={{ borderColor: 'var(--border)' }}>
                        {wishFailed && linkedWish && (
                          <>
                            <button
                              type="button"
                              onClick={async () => {
                                try {
                                  await api.recoverWish(linkedWish.id)
                                  showToast(`已确认并恢复「${p.name}」`)
                                  loadWishes()
                                } catch (e2) {
                                  showToast(e2.message)
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer"
                              style={{ backgroundColor: 'var(--success)', color: '#fff' }}
                            >
                              <CheckCircle2 size={12} /> 确认并恢复可用
                            </button>
                            <button
                              type="button"
                              onClick={async () => {
                                if (!window.confirm(`确定基于「${p.name}」重新执行上次任务吗？（不会新建另一个 App）`)) return
                                try {
                                  await api.retryWish(linkedWish.id)
                                  showToast(`已重新启动「${p.name}」的上次任务`)
                                  loadWishes()
                                } catch (e2) {
                                  showToast(e2.message)
                                }
                              }}
                              className="px-2.5 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer"
                              style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                            >
                              <RotateCw size={12} /> 重试上次任务
                            </button>
                          </>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleOpenWishAction(p, 'iterate')}
                          className="px-2.5 py-1.5 rounded-xl font-semibold inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        >
                          <Pencil size={12} /> 迭代修改
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOpenWishAction(p, 'widget')}
                          className="px-2.5 py-1.5 rounded-xl font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                        >
                          <LayoutGrid size={12} style={{ color: 'var(--accent)' }} />
                          {hasWidget ? '重做小组件' : '生成小组件'}
                        </button>
                        {linkedWish?.has_snapshot && (
                          <button
                            type="button"
                            onClick={() => void handleOpenWishAction(p, 'versions')}
                            className="px-2.5 py-1.5 rounded-xl font-medium inline-flex items-center gap-1 cursor-pointer"
                            style={{ backgroundColor: 'var(--warn-soft)', color: 'var(--warn)' }}
                          >
                            <History size={12} /> 版本历史
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => void handleOpenWishAction(p, 'customize')}
                          className="px-2.5 py-1.5 rounded-xl font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          <Palette size={12} /> 改名/图标
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const w = await ensureWishForPlugin(p)
                              await api.downloadFile(api.exportWishZipUrl(w.id), `${p.id}.zip`)
                            } catch (e2) {
                              showToast(e2.message)
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          <Download size={12} /> 导出包
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const w = await ensureWishForPlugin(p)
                              await api.downloadFile(api.exportWishDataUrl(w.id), `${p.id}_data.zip`)
                            } catch (e2) {
                              showToast(e2.message)
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          <Database size={12} /> 备份数据
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (!window.confirm(`确定清空「${p.name}」的本地测试数据并恢复初始状态吗？（代码不受影响）`)) return
                            try {
                              const w = await ensureWishForPlugin(p)
                              await api.resetWishData(w.id)
                              showToast(`已重置「${p.name}」本地数据`)
                              loadAll()
                            } catch (e2) {
                              showToast(e2.message)
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          <RotateCcw size={12} /> 重置数据
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              const w = await ensureWishForPlugin(p)
                              await api.autofixWish(w.id)
                              showToast(`已启动 AI 自动诊断修复「${p.name}」`)
                              loadWishes()
                            } catch (e2) {
                              showToast(e2.message)
                            }
                          }}
                          className="px-2.5 py-1.5 rounded-xl font-medium inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          <Wrench size={12} /> AI 修 Bug
                        </button>
                        <button
                          type="button"
                          onClick={() => void handleOpenWishAction(p, 'logs')}
                          className="px-2.5 py-1.5 rounded-xl inline-flex items-center gap-1 cursor-pointer"
                          style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        >
                          <Terminal size={12} /> 完整日志
                        </button>
                      </div>
                    )}
                  </div>
                )})}
              </div>
            </div>
          )}

          {tab === 'wish' && (
            <WishPoolView
              wishes={wishes}
              plugins={plugins}
              agyAvailable={agyAvailable}
              initialSubTab={wishSubTab}
              externalAction={wishExternalAction}
              onExternalActionHandled={() => setWishExternalAction(null)}
              onNotify={showToast}
              onWishCreated={(w) => {
                knownWishStatusRef.current[w.id] = w.status
                showToast(`已收到愿望「${w.title}」，电脑端开始自动生成部署...`)
                loadWishes()
              }}
              onRefresh={() => {
                loadWishes()
                loadAll()
              }}
              onOpenAppById={async (appId) => {
                const plugRes = await api.listPlugins()
                const list = plugRes.plugins || []
                setPlugins(list)
                const target = list.find((p) => p.id === appId)
                if (target) void openPlugin(target)
                else showToast('未找到该工具，请刷新后重试')
              }}
              onGoHome={() => {
                loadAll()
                setTab('apps')
              }}
            />
          )}

          {tab === 'help' && <HelpView />}

          {tab === 'settings' && (
            <div className="space-y-5 max-w-3xl">
              {/* Sub-page Back Header when inside a secondary settings page */}
              {settingsSub && (
                <button
                  type="button"
                  onClick={() => setSettingsSub(null)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold cursor-pointer"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                >
                  <ChevronLeft size={14} /> 返回设置首页
                </button>
              )}

              {/* Level-1 Grouped Settings Menu */}
              {!settingsSub && (
                <>
                  {/* Mobile Quick Status Card (moved from topbar so Home Screen stays full-bleed) */}
                  <div className="md:hidden ui-card p-4 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div
                        className="w-9 h-9 rounded-xl flex items-center justify-center shrink-0"
                        style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                      >
                        <Wrench size={18} />
                      </div>
                      <div className="min-w-0">
                        <div className="font-bold text-sm truncate">{settings.toolbox_name}</div>
                        <div className="text-[11px]" style={{ color: 'var(--ink-secondary)' }}>
                          {runningCount} / {enabledCount} 个服务在线 · {sysInfo?.preferred_ip || '局域网'}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        onClick={toggleMobileCompact}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer"
                        style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                      >
                        {mobileCompact ? <><ListFilter size={13} /> 卡片</> : <><Grid3x3 size={13} /> 桌面</>}
                      </button>
                      <button
                        onClick={loadAll}
                        className="p-2 rounded-xl cursor-pointer"
                        style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                        aria-label="刷新"
                      >
                        <RefreshCw size={15} />
                      </button>
                      <button
                        onClick={handleForceRefresh}
                        disabled={forceRefreshing}
                        className="px-2.5 py-1.5 rounded-xl text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-60"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                        aria-label="强制刷新"
                        title="清除图标与页面缓存并重新加载"
                      >
                        <RotateCw size={13} className={forceRefreshing ? 'animate-spin' : ''} />
                        <span>强制刷新</span>
                      </button>
                      <button
                        onClick={toggleTheme}
                        className="p-2 rounded-xl cursor-pointer"
                        style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                        aria-label="切换主题"
                      >
                        {settings.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <h1 className="text-xl md:text-2xl font-bold m-0">全局设置</h1>
                    <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
                      按功能分块管理手机连接、外观壁纸与系统备份
                    </p>
                  </div>

                  {/* Group 1: Connect & Network */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold px-1" style={{ color: 'var(--ink-secondary)' }}>连接与网络</div>
                    <div className="ui-card overflow-hidden divide-y" style={{ borderColor: 'var(--border)' }}>
                      <button
                        type="button"
                        onClick={() => setSettingsSub('connect')}
                        className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-90 bg-transparent border-0"
                        style={{ color: 'var(--ink)' }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(0,113,227,0.14)', color: '#0071E3' }}>
                            <Smartphone size={18} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold">手机连接与局域网中心</div>
                            <div className="text-xs truncate mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                              {sysInfo?.tunnel_enabled
                                ? 'HTTPS 穿透隧道在线 · 扫码、隧道开关与各工具直连'
                                : `局域网 ${sysInfo?.preferred_ip || '—'}:${sysInfo?.port || 9000} · 扫码与隧道开关`}
                            </div>
                          </div>
                        </div>
                        <ChevronRight size={17} className="shrink-0" style={{ color: 'var(--ink-muted)' }} />
                      </button>
                    </div>
                  </div>

                  {/* Group 2: Appearance & Personalization */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold px-1" style={{ color: 'var(--ink-secondary)' }}>外观与个性化</div>
                    <div className="ui-card overflow-hidden divide-y" style={{ borderColor: 'var(--border)' }}>
                      <button
                        type="button"
                        onClick={() => setSettingsSub('appearance')}
                        className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-90 bg-transparent border-0"
                        style={{ color: 'var(--ink)' }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(139,92,246,0.14)', color: '#8B5CF6' }}>
                            <Palette size={18} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold">名称、主题与桌面壁纸</div>
                            <div className="text-xs truncate mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                              {settings.toolbox_name} · {settings.theme === 'dark' ? '深邃暗色' : '暖纸亮色'} · 电脑/手机独立壁纸
                            </div>
                          </div>
                        </div>
                        <ChevronRight size={17} className="shrink-0" style={{ color: 'var(--ink-muted)' }} />
                      </button>
                    </div>
                  </div>

                  {/* Group 2.5: AI & Personal Preferences */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold px-1" style={{ color: 'var(--ink-secondary)' }}>AI 与个人偏好</div>
                    <div className="ui-card overflow-hidden divide-y" style={{ borderColor: 'var(--border)' }}>
                      <button
                        type="button"
                        onClick={() => setSettingsSub('habits')}
                        className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-90 bg-transparent border-0"
                        style={{ color: 'var(--ink)' }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(236,72,153,0.14)', color: '#EC4899' }}>
                            <UserCog size={18} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold">个人使用习惯</div>
                            <div className="text-xs truncate mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                              {settings.auto_apply_habits !== false ? '已启用自动注入新许愿与迭代' : '未自动注入'} · {habitsMeta ? `更新于 ${habitsMeta}` : '可一键从过往指令提炼'}
                            </div>
                          </div>
                        </div>
                        <ChevronRight size={17} className="shrink-0" style={{ color: 'var(--ink-muted)' }} />
                      </button>
                    </div>
                  </div>

                  {/* Group 3: System & Data */}
                  <div className="space-y-2">
                    <div className="text-xs font-bold px-1" style={{ color: 'var(--ink-secondary)' }}>系统与数据安全</div>
                    <div className="ui-card overflow-hidden divide-y" style={{ borderColor: 'var(--border)' }}>
                      <button
                        type="button"
                        onClick={() => setSettingsSub('system')}
                        className="w-full p-4 flex items-center justify-between gap-3 text-left cursor-pointer hover:opacity-90 bg-transparent border-0"
                        style={{ color: 'var(--ink)' }}
                      >
                        <div className="flex items-center gap-3 min-w-0">
                          <div className="w-10 h-10 rounded-xl flex items-center justify-center shrink-0" style={{ backgroundColor: 'rgba(22,163,74,0.14)', color: '#16A34A' }}>
                            <HardDrive size={18} />
                          </div>
                          <div className="min-w-0">
                            <div className="text-sm font-semibold">开机自启、整机备份与系统信息</div>
                            <div className="text-xs truncate mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                              {autostart.enabled ? '开机静默自启已开启' : '开机自启未开启'} · ZIP 备份与防覆盖恢复
                            </div>
                          </div>
                        </div>
                        <ChevronRight size={17} className="shrink-0" style={{ color: 'var(--ink-muted)' }} />
                      </button>
                    </div>
                  </div>
                </>
              )}

              {/* Sub-page 1: Mobile Connect & LAN Center */}
              {settingsSub === 'connect' && (
                <div className="space-y-5">
                  <div>
                    <h1 className="text-xl md:text-2xl font-bold m-0">手机连接与局域网中心</h1>
                    <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
                      手机只需收藏工具箱入口地址，即可在家庭局域网或 HTTPS 隧道下随时使用全部工具
                    </p>
                  </div>

                  {sysInfo && sysInfo.is_hyperv_nat && !sysInfo.tunnel_enabled && (
                    <div
                      className="rounded-2xl p-3.5 border text-xs leading-relaxed"
                      style={{ backgroundColor: 'var(--warn-soft)', borderColor: 'var(--warn)' }}
                    >
                      <div className="font-bold" style={{ color: 'var(--warn)' }}>
                        检测到当前运行在 Hyper-V 虚拟内网（{sysInfo.preferred_ip}）
                      </div>
                      <div className="mt-0.5" style={{ color: 'var(--ink)' }}>
                        如需手机浏览器开摄像头实时扫码，请点击下方 <strong>「开启 HTTPS 穿透隧道」</strong>；平时在家只浏览管理数据可直接用下方局域网/宿主机 IP。
                      </div>
                    </div>
                  )}

                  {sysInfo && (
                    <div className="ui-card p-5 flex flex-col md:flex-row items-center gap-6">
                      <div className="p-3 rounded-2xl bg-[#FCFAF6] border border-[#E5DEC9] shrink-0">
                        <img
                          src={api.qrUrl(sysInfo.toolbox_mobile_url || sysInfo.toolbox_lan_url)}
                          alt="工具箱手机入口二维码"
                          className="w-44 h-44 block rounded-lg"
                        />
                      </div>
                      <div className="flex-1 space-y-3 text-center md:text-left w-full">
                        <div className="flex flex-wrap items-center justify-center md:justify-start gap-2">
                          <div className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-medium" style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}>
                            <Wifi size={13} /> {sysInfo.tunnel_enabled ? 'HTTPS 穿透隧道入口' : '局域网统一入口'}
                          </div>
                          {sysInfo.tunnel_available && (
                            <>
                              <button
                                onClick={handleToggleTunnel}
                                disabled={tunnelBusy}
                                className="px-3 py-1 rounded-full text-xs font-semibold cursor-pointer"
                                style={{
                                  backgroundColor: sysInfo.tunnel_enabled ? 'var(--success-soft)' : 'var(--accent)',
                                  color: sysInfo.tunnel_enabled ? 'var(--success)' : '#fff',
                                }}
                              >
                                {tunnelBusy ? '处理中...' : sysInfo.tunnel_enabled ? '● 关闭穿透隧道' : '开启 HTTPS 穿透隧道'}
                              </button>
                              {sysInfo.tunnel_enabled && (
                                <button
                                  onClick={handleRestartTunnel}
                                  disabled={tunnelBusy}
                                  className="px-2.5 py-1 rounded-full text-xs font-medium cursor-pointer"
                                  style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                                >
                                  <RefreshCw size={11} className="inline mr-1" />换一个新隧道
                                </button>
                              )}
                            </>
                          )}
                        </div>
                        {/* 3-Step Clear Flow Indicator */}
                        <div className="flex flex-wrap items-center justify-center md:justify-start gap-1.5 text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                          <span style={{ color: sysInfo.tunnel_enabled ? 'var(--success)' : 'var(--ink)' }}>
                            {sysInfo.tunnel_enabled ? '✓' : '①'} 开启穿透
                          </span>
                          <span>→</span>
                          <span style={{
                            color: tunnelProbe.status === 'ready'
                              ? 'var(--success)'
                              : tunnelProbe.status === 'failed'
                              ? 'var(--danger)'
                              : tunnelProbe.status === 'checking'
                              ? 'var(--accent)'
                              : 'var(--ink-muted)',
                          }}>
                            {tunnelProbe.status === 'ready'
                              ? `✓ 已测通 (${tunnelProbe.latencyMs}ms)`
                              : tunnelProbe.status === 'checking'
                              ? '⏳ 自动测通中...'
                              : tunnelProbe.status === 'failed'
                              ? '⚠ 暂未连通'
                              : '② 自动测通'}
                          </span>
                          <span>→</span>
                          <span style={{ color: tunnelProbe.status === 'ready' ? 'var(--ink)' : 'var(--ink-muted)' }}>
                            ③ 打开 HTTPS 应用广场
                          </span>
                        </div>
                        <div className="ui-subtle rounded-xl px-3.5 py-2.5 flex items-center gap-2 font-mono text-xs break-all">
                          <span className="flex-1 select-all">{sysInfo.toolbox_mobile_url || sysInfo.toolbox_lan_url}</span>
                          <button
                            onClick={() => copyText(sysInfo.toolbox_mobile_url || sysInfo.toolbox_lan_url)}
                            className="px-2.5 py-1 rounded-lg font-sans font-medium cursor-pointer shrink-0"
                            style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                          >
                            {copiedUrl === (sysInfo.toolbox_mobile_url || sysInfo.toolbox_lan_url) ? <span className="inline-flex items-center gap-1"><Check size={13} />已复制</span> : <span className="inline-flex items-center gap-1"><Copy size={13} />复制</span>}
                          </button>
                        </div>
                        {sysInfo.tunnel_enabled && sysInfo.toolbox_tunnel_url && !localClient && window.location.protocol !== 'https:' && (
                          <div className="space-y-1.5">
                            {tunnelProbe.status === 'ready' ? (
                              <a
                                href={sysInfo.toolbox_tunnel_url}
                                className="w-full py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-sm"
                                style={{ backgroundColor: 'var(--success)', color: '#fff' }}
                              >
                                <ExternalLink size={14} /> 立即用 HTTPS 打开应用广场（支持实时摄像头扫码）
                              </a>
                            ) : (
                              <div className="flex items-center gap-2">
                                <button
                                  type="button"
                                  disabled
                                  className="flex-1 py-2.5 px-4 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 opacity-65"
                                  style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink-secondary)' }}
                                >
                                  {tunnelProbe.status === 'failed' ? '⚠ 隧道暂未连通' : '⏳ 正在等待公网域名生效，测通后可点击...'}
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleManualRetestTunnel()}
                                  disabled={tunnelRetesting}
                                  className="px-3 py-2.5 rounded-xl text-xs font-medium inline-flex items-center gap-1 cursor-pointer active:scale-95 transition shrink-0 disabled:opacity-70"
                                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                                >
                                  <RefreshCw size={12} className={tunnelRetesting ? 'animate-spin' : ''} />
                                  {tunnelRetesting ? '检测中' : '重测'}
                                </button>
                              </div>
                            )}
                            <div
                              className="text-[11px] min-h-[18px] leading-[18px] text-left pl-1"
                              style={{
                                color:
                                  tunnelProbe.status === 'ready'
                                    ? 'var(--success)'
                                    : tunnelProbe.status === 'failed'
                                    ? 'var(--danger)'
                                    : 'var(--ink-muted)',
                              }}
                            >
                              {tunnelProbe.status === 'ready'
                                ? `已测通（${tunnelProbe.latencyMs}ms），点击上方按钮即可用 HTTPS 回到应用广场`
                                : tunnelProbe.status === 'failed'
                                ? (tunnelProbe.error || '隧道暂时无法连通，建议点「换一个新隧道」重试')
                                : `${String(tunnelProbe.error || '正在验证公网连通性').replace(/\.+$/, '')}${'.'.repeat(probeDots)}`}
                            </div>
                          </div>
                        )}
                        <div className="flex items-center justify-between gap-2 text-xs pt-2 border-t" style={{ borderColor: 'var(--border)' }}>
                          <span style={{ color: 'var(--ink-secondary)' }}>
                            启动工具箱时自动开启穿透（推荐关闭，需要时再手动开启）
                          </span>
                          <button
                            type="button"
                            onClick={async () => {
                              const next = !settings.auto_tunnel
                              await api.updateSettings({ auto_tunnel: next })
                              setSettings((s) => ({ ...s, auto_tunnel: next }))
                              showToast(next ? '已开启：下次启动工具箱将自动建立穿透' : '已关闭自动穿透：以后按需手动开启')
                            }}
                            className="px-3 py-1 rounded-full text-[11px] font-semibold cursor-pointer shrink-0"
                            style={{
                              backgroundColor: settings.auto_tunnel ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                              color: settings.auto_tunnel ? 'var(--accent)' : 'var(--ink-muted)',
                            }}
                          >
                            {settings.auto_tunnel ? '自动开启' : '按需手动'}
                          </button>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs pt-1 justify-center md:justify-start">
                          <span style={{ color: 'var(--ink-secondary)' }}>自定义局域网/宿主机 IP（仅用于 HTTP 二维码，不支持视频扫码）：</span>
                          <input
                            className="ui-input py-1 px-2 text-xs font-mono w-36"
                            placeholder="如 192.168.1.10"
                            value={customIpInput}
                            onChange={(e) => setCustomIpInput(e.target.value)}
                          />
                          <button
                            onClick={async () => {
                              await api.updateSettings({ preferred_ip: customIpInput.trim() })
                              loadAll()
                              showToast(customIpInput.trim() ? `已设置自定义 IP：${customIpInput.trim()}` : '已恢复自动探测 IP')
                            }}
                            className="px-2.5 py-1 rounded-lg cursor-pointer"
                            style={{ backgroundColor: 'var(--surface-subtle)' }}
                          >
                            应用
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 text-xs pt-2 border-t justify-center md:justify-start" style={{ borderColor: 'var(--border)' }}>
                          <span style={{ color: 'var(--ink-secondary)' }}>
                            公网隧道访问 PIN 码（仅公网生效，家里局域网免密）：
                          </span>
                          <input
                            type="password"
                            inputMode="numeric"
                            className="ui-input py-1 px-2 text-xs font-mono w-28"
                            placeholder={settings.tunnel_pin ? '已设保护' : '4~8位数字'}
                            value={pinInput}
                            onChange={(e) => setPinInput(e.target.value)}
                          />
                          <button
                            onClick={async () => {
                              const nextPin = pinInput.trim()
                              await api.updateSettings({ tunnel_pin: nextPin })
                              setPinInput(nextPin)
                              loadAll()
                              showToast(nextPin ? '已保存公网 HTTPS 隧道 PIN 码（重启也会保留）' : '已关闭公网隧道 PIN 码')
                            }}
                            className="px-2.5 py-1 rounded-lg font-medium cursor-pointer"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                          >
                            保存
                          </button>
                          {settings.tunnel_pin && (
                            <button
                              onClick={async () => {
                                await api.updateSettings({ tunnel_pin: '' })
                                setPinInput('')
                                loadAll()
                                showToast('已清除公网隧道 PIN 码')
                              }}
                              className="px-2 py-1 rounded-lg cursor-pointer"
                              style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
                            >
                              清除
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  )}

                  <div className="space-y-3">
                    <h2 className="text-sm font-bold m-0">各工具直连地址</h2>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      {plugins.map((p) => {
                        const displayUrl = p.urls.raw_tunnel_url || p.urls.raw_lan_url
                        return (
                          <div key={p.id} className="ui-card p-3.5 space-y-2.5">
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2.5 min-w-0">
                                <ToolIcon pluginId={p.id} name={p.icon} color={p.accent_color} size={20} offline={!p.status.running} iconVer={[p.icon_ver, iconBustNonce].filter(Boolean).join('_')} />
                                <div className="min-w-0">
                                  <div className="font-semibold text-sm truncate">{p.name}</div>
                                  <div className="text-[11px]" style={{ color: p.status.running ? 'var(--success)' : 'var(--ink-muted)' }}>
                                    {p.status.running ? (p.urls.tunnel_url ? '在线 · HTTPS 隧道' : '服务在线') : '服务未启动'}
                                  </div>
                                </div>
                              </div>
                              <button
                                onClick={() =>
                                  setQrState({
                                    open: true,
                                    title: `${p.name} · 手机直连`,
                                    subtitle: p.urls.tunnel_url ? 'HTTPS 隧道直连' : `端口 ${p.server.port}`,
                                    url: p.urls.mobile_url || p.urls.lan_url,
                                    extraLinks: p.urls.extra_links || [],
                                  })
                                }
                                className="p-2 rounded-xl cursor-pointer"
                                style={{ backgroundColor: 'var(--surface-subtle)' }}
                              >
                                <QrCode size={16} />
                              </button>
                            </div>
                            <div className="ui-subtle rounded-lg px-2.5 py-1.5 font-mono text-[11px] break-all">
                              {displayUrl}
                            </div>
                            <div className="flex gap-2">
                              <button
                                onClick={() => copyText(displayUrl)}
                                className="flex-1 py-1.5 rounded-lg text-xs cursor-pointer"
                                style={{ backgroundColor: 'var(--surface-subtle)' }}
                              >
                                {copiedUrl === displayUrl ? '已复制' : '复制链接'}
                              </button>
                              <button
                                onClick={() => openPlugin(p)}
                                className="flex-1 py-1.5 rounded-lg text-xs font-medium cursor-pointer"
                                style={{ backgroundColor: p.accent_color, color: '#fff' }}
                              >
                                打开
                              </button>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-page 2: Appearance, Name & Wallpapers */}
              {settingsSub === 'appearance' && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-xl md:text-2xl font-bold m-0">名称、主题与桌面壁纸</h1>
                    <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
                      亮暗主题会自动透传同步至已接入的子工具
                    </p>
                  </div>

                  <div className="ui-card p-5 space-y-5">
                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
                        平台显示名称
                      </label>
                      <div className="flex gap-2">
                        <input
                          className="ui-input flex-1"
                          value={settings.toolbox_name}
                          onChange={(e) => setSettings((s) => ({ ...s, toolbox_name: e.target.value }))}
                        />
                        <button
                          onClick={async () => {
                            await api.updateSettings({ toolbox_name: settings.toolbox_name })
                            showToast('已保存平台名称')
                          }}
                          className="px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer"
                          style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                        >
                          保存
                        </button>
                      </div>
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
                        全局外观主题
                      </label>
                      <div className="grid grid-cols-2 gap-3">
                        {[
                          { id: 'light', label: '暖纸书房亮色', desc: '#F5F2EB 柔和护眼暖纸感' },
                          { id: 'dark', label: '深邃暗色模式', desc: '#0F1117 夜间舒适低眩光' },
                        ].map((opt) => (
                          <button
                            key={opt.id}
                            onClick={async () => {
                              setSettings((s) => ({ ...s, theme: opt.id }))
                              applyTheme(opt.id)
                              await api.updateSettings({ theme: opt.id })
                              loadAll()
                            }}
                            className="p-3.5 rounded-xl text-left cursor-pointer transition"
                            style={{
                              backgroundColor: settings.theme === opt.id ? 'var(--accent-soft)' : 'var(--surface-subtle)',
                              border: `1.5px solid ${settings.theme === opt.id ? 'var(--accent)' : 'var(--border)'}`,
                            }}
                          >
                            <div className="font-semibold text-sm">{opt.label}</div>
                            <div className="text-xs mt-0.5" style={{ color: 'var(--ink-secondary)' }}>{opt.desc}</div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-3">
                      <label className="block text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
                        自定义桌面背景壁纸（电脑端与手机端独立设置）
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="ui-subtle rounded-xl p-3 space-y-2">
                          <div className="text-xs font-semibold">💻 电脑端桌面壁纸</div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                            >
                              <ImageIcon size={13} /> 选择图片
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0]
                                  if (f) handleUploadWallpaper(f, 'desktop')
                                  e.target.value = ''
                                }}
                              />
                            </label>
                            {settings.wallpaper_desktop_ver && (
                              <button
                                onClick={() => handleClearWallpaper('desktop')}
                                className="px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                              >
                                恢复默认
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="ui-subtle rounded-xl p-3 space-y-2">
                          <div className="text-xs font-semibold">📱 手机端桌面壁纸</div>
                          <div className="flex flex-wrap items-center gap-2">
                            <label
                              className="px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                              style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                            >
                              <ImageIcon size={13} /> 选择图片
                              <input
                                type="file"
                                accept="image/*"
                                className="hidden"
                                onChange={(e) => {
                                  const f = e.target.files?.[0]
                                  if (f) handleUploadWallpaper(f, 'mobile')
                                  e.target.value = ''
                                }}
                              />
                            </label>
                            {(settings.wallpaper_mobile_ver || settings.wallpaper_ver) && (
                              <button
                                onClick={() => handleClearWallpaper('mobile')}
                                className="px-3 py-1.5 rounded-lg text-xs cursor-pointer"
                                style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                              >
                                恢复默认
                              </button>
                            )}
                          </div>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-page 3: Personal Habits (AI distilled from past wish prompts) */}
              {settingsSub === 'habits' && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-xl md:text-2xl font-bold m-0">个人使用习惯</h1>
                    <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
                      从你过往的小程序许愿与迭代指令中提炼共性偏好，生成新应用或迭代时自动参考，减少反复叮嘱和返工
                    </p>
                  </div>

                  <div className="ui-card p-5 space-y-4">
                    <div className="flex items-center justify-between gap-3 ui-subtle rounded-xl px-3.5 py-3">
                      <div>
                        <div className="text-xs font-semibold">自动应用到所有新许愿与迭代</div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                          开启后，每次调用 AI 开发或迭代时都会附带下方个人偏好清单
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={async () => {
                          const next = settings.auto_apply_habits === false
                          setSettings((s) => ({ ...s, auto_apply_habits: next }))
                          try {
                            await api.updateSettings({ auto_apply_habits: next })
                            showToast(next ? '已开启自动应用个人习惯' : '已关闭自动应用个人习惯')
                          } catch (e) {
                            showToast(e.message)
                          }
                        }}
                        className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
                        style={{
                          backgroundColor: settings.auto_apply_habits !== false ? 'var(--success-soft)' : 'var(--surface)',
                          color: settings.auto_apply_habits !== false ? 'var(--success)' : 'var(--ink)',
                          border: `1px solid ${settings.auto_apply_habits !== false ? 'var(--success)' : 'var(--border-strong)'}`,
                        }}
                      >
                        {settings.auto_apply_habits !== false ? '已开启' : '已关闭'}
                      </button>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        disabled={habitsBusy}
                        onClick={async () => {
                          setHabitsBusy(true)
                          try {
                            const res = await api.analyzePersonalHabits(true)
                            setHabitsDraft(res.habits || '')
                            setHabitsMeta(res.updated_at || '')
                            if (res.settings) setSettings(res.settings)
                            showToast(
                              res.source === 'ai'
                                ? 'AI 已分析全部过往指令并刷新个人习惯'
                                : '已通过本地规则提炼个人习惯并保存'
                            )
                          } catch (e) {
                            showToast(e.message)
                          } finally {
                            setHabitsBusy(false)
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                        style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                      >
                        {habitsBusy ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
                        一键分析提炼（基于过往指令）
                      </button>
                      <button
                        type="button"
                        disabled={habitsBusy}
                        onClick={async () => {
                          setHabitsBusy(true)
                          try {
                            const res = await api.analyzePersonalHabits(false)
                            setHabitsDraft(res.habits || '')
                            setHabitsMeta(res.updated_at || '')
                            if (res.settings) setSettings(res.settings)
                            showToast('已快速提炼个人习惯（不耗 AI 额度）')
                          } catch (e) {
                            showToast(e.message)
                          } finally {
                            setHabitsBusy(false)
                          }
                        }}
                        className="px-3 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                        style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                      >
                        <RefreshCw size={13} /> 快速本地提炼
                      </button>
                      {habitsMeta && (
                        <span className="text-[11px] font-mono ml-auto" style={{ color: 'var(--ink-muted)' }}>
                          上次更新：{habitsMeta}
                        </span>
                      )}
                    </div>

                    <div>
                      <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
                        个人偏好正文（可随时手动修改增删）
                      </label>
                      <textarea
                        rows={11}
                        className="ui-input w-full resize-y leading-relaxed text-xs"
                        placeholder={'点击上方「一键分析提炼」，或手动写下你的习惯偏好，例如：\n- 复刻老软件必须高度还原历史界面与真实素材\n- 严禁使用 AI 生成的假图或占位图\n- 不要在页面顶部弹出多余提示横幅'}
                        value={habitsDraft}
                        onChange={(e) => setHabitsDraft(e.target.value)}
                      />
                    </div>

                    <div className="flex justify-end">
                      <button
                        type="button"
                        disabled={habitsSaving}
                        onClick={async () => {
                          setHabitsSaving(true)
                          try {
                            const updated = await api.updateSettings({
                              personal_habits: habitsDraft,
                              personal_habits_updated_at: new Date().toISOString().slice(0, 16).replace('T', ' '),
                            })
                            setSettings(updated)
                            setHabitsMeta(updated.personal_habits_updated_at || '')
                            showToast('已保存个人使用习惯')
                          } catch (e) {
                            showToast(e.message)
                          } finally {
                            setHabitsSaving(false)
                          }
                        }}
                        className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-55"
                        style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                      >
                        {habitsSaving ? <Loader2 size={14} className="animate-spin" /> : <Check size={14} />}
                        保存设置
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-page 4: System Autostart, Backup & Host Info */}
              {settingsSub === 'system' && (
                <div className="space-y-4">
                  <div>
                    <h1 className="text-xl md:text-2xl font-bold m-0">开机自启、整机备份与系统信息</h1>
                    <p className="text-xs md:text-sm m-0 mt-1" style={{ color: 'var(--ink-secondary)' }}>
                      管理 Windows 静默常驻启动与全量配置/许愿 App 迁移备份
                    </p>
                  </div>

                  <div className="ui-card p-5 space-y-4">
                    {autostart.supported && (
                      <div className="flex items-center justify-between gap-3 ui-subtle rounded-xl px-3.5 py-3">
                        <div>
                          <div className="text-xs font-semibold">Windows 开机自动静默启动工具箱</div>
                          <div className="text-[11px] mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                            电脑开机后自动最小化驻留托盘，手机在家随时可用全部工具
                          </div>
                        </div>
                        <button
                          onClick={async () => {
                            try {
                              const next = !autostart.enabled
                              const r = await api.setAutostart(next)
                              setAutostart((a) => ({ ...a, enabled: r.enabled }))
                              showToast(r.enabled ? '已开启 Windows 开机静默自启动' : '已关闭开机自启动')
                            } catch (e) {
                              showToast(e.message)
                            }
                          }}
                          className="px-3.5 py-1.5 rounded-xl text-xs font-semibold cursor-pointer shrink-0"
                          style={{
                            backgroundColor: autostart.enabled ? 'var(--success-soft)' : 'var(--surface)',
                            color: autostart.enabled ? 'var(--success)' : 'var(--ink)',
                            border: `1px solid ${autostart.enabled ? 'var(--success)' : 'var(--border-strong)'}`,
                          }}
                        >
                          {autostart.enabled ? '已开启' : '未开启'}
                        </button>
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2.5">
                      <button
                        type="button"
                        onClick={handleForceRefresh}
                        disabled={forceRefreshing}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                        style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)', border: '1px solid var(--border-strong)' }}
                      >
                        <RotateCw size={14} className={forceRefreshing ? 'animate-spin' : ''} />
                        {forceRefreshing ? '正在清缓存刷新...' : '强制刷新页面与图标缓存'}
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await api.downloadFile(api.backupZipUrl(), 'MyAppMG_backup.zip')
                            showToast('已开始下载工具箱完整备份 ZIP')
                          } catch (e) {
                            showToast(e.message)
                          }
                        }}
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
                      >
                        <HardDrive size={14} /> 一键备份配置与许愿 App (ZIP)
                      </button>
                      <label
                        className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                        style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
                      >
                        <Upload size={14} /> {restoreBusy ? '正在恢复...' : '从备份 ZIP 恢复'}
                        <input
                          type="file"
                          accept=".zip,application/zip"
                          className="hidden"
                          disabled={restoreBusy}
                          onChange={(e) => {
                            const f = e.target.files?.[0]
                            e.target.value = ''
                            if (!f) return
                            if (!window.confirm('从备份恢复将覆盖当前工具箱配置、壁纸与许愿池记录（恢复前会自动在硬盘生成防误覆盖快照），确认继续？')) return
                            setRestoreBusy(true)
                            const reader = new FileReader()
                            reader.onload = async () => {
                              try {
                                await api.restoreBackupZip(String(reader.result || ''))
                                showToast('备份恢复成功！已刷新全部配置与工具列表')
                                await loadAll()
                                await loadWishes()
                              } catch (err) {
                                showToast(err.message)
                              } finally {
                                setRestoreBusy(false)
                              }
                            }
                            reader.readAsDataURL(f)
                          }}
                        />
                      </label>
                    </div>

                    {sysInfo && (
                      <div className="pt-3 border-t text-xs space-y-1.5" style={{ borderColor: 'var(--border)', color: 'var(--ink-secondary)' }}>
                        <div>主机名：<span className="font-mono">{sysInfo.hostname}</span></div>
                        <div>工具箱端口：<span className="font-mono">{sysInfo.port}</span></div>
                        <div>全部局域网 IP：<span className="font-mono">{sysInfo.lan_ips.join(', ')}</span></div>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
          </div>
        </div>
      </main>

      {/* Mobile Bottom Tab Bar (Frosted Glassmorphism) */}
      <nav className="md:hidden fixed bottom-0 left-0 right-0 z-30 border-t safe-bottom ui-glass-bar">
        <div className="grid grid-cols-5 px-1 pt-1.5 pb-1">
          {MOBILE_TAB_ITEMS.map((item) => {
            const Icon = item.icon
            const active = tab === item.id || (item.id === 'help' && tab === 'tech')
            return (
              <button
                key={item.id}
                onClick={() => {
                  setTab(item.id)
                  if (item.id === 'settings') setSettingsSub(null)
                }}
                className="flex flex-col items-center justify-center py-1 gap-0.5 rounded-xl cursor-pointer"
                style={{ color: active ? 'var(--accent)' : 'var(--ink-secondary)' }}
              >
                <Icon size={20} strokeWidth={active ? 2.3 : 1.8} />
                <span className="text-[11px] font-medium">{item.shortLabel}</span>
              </button>
            )
          })}
        </div>
      </nav>

      {/* Modals */}
      <QrModal
        open={qrState.open}
        onClose={() => setQrState((s) => ({ ...s, open: false }))}
        title={qrState.title}
        subtitle={qrState.subtitle}
        url={qrState.url}
        extraLinks={qrState.extraLinks}
      />
      <LogsModal plugin={logsPlugin} onClose={() => setLogsPlugin(null)} />
      <InstallPluginModal
        open={installOpen}
        onClose={() => setInstallOpen(false)}
        onInstalled={() => {
          showToast('工具安装成功！')
          loadAll()
        }}
      />
      <WidgetPickerModal
        open={widgetPickerOpen}
        onClose={() => setWidgetPickerOpen(false)}
        plugins={plugins.filter((p) => p.enabled)}
        activePage={mobilePage}
        totalPages={Math.max(2, Number(settings.desktop_page_count || 2), ...(settings.desktop_widgets || []).map((w) => Number(w.page || 0) + 1))}
        onAddWidget={handleAddWidget}
      />

      {/* Persistent MusicMG Shell Viewport (stays mounted in background for 0ms seamless playback!) */}
      {musicSession && (
        <div
          className={`fixed top-0 left-0 right-0 h-[100dvh] bg-[var(--canvas)] ${
            activeAppId === 'musicmg'
              ? 'z-[60] opacity-100 pointer-events-auto'
              : 'z-[-1] opacity-0 pointer-events-none'
          }`}
        >
          <iframe
            ref={musicIframeRef}
            src={musicSession.url}
            title="musicmg"
            className="w-full h-full border-0 block bg-[var(--canvas)]"
            allow="autoplay; clipboard-write"
          />
        </div>
      )}

      {/* Foreground App Shell Viewport for BookMG / Douban / Wish Apps */}
      {otherApp && activeAppId === otherApp.id && (
        <div className="fixed top-0 left-0 right-0 h-[100dvh] z-[60] bg-[var(--canvas)]">
          {!otherAppReady && (
            <div className="absolute inset-0 z-10 flex flex-col items-center justify-center gap-3 p-6 bg-[var(--canvas)]">
              <div className="text-sm font-semibold" style={{ color: 'var(--ink)' }}>
                正在打开「{otherApp.name || otherApp.id}」...
              </div>
              <button
                type="button"
                onClick={() => {
                  setOtherApp(null)
                  setActiveAppId(null)
                }}
                className="px-4 py-2 rounded-full text-xs font-semibold cursor-pointer"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
              >
                ← 返回工具箱
              </button>
            </div>
          )}
          <iframe
            key={otherApp.nonce}
            src={otherApp.url}
            title={otherApp.id}
            onLoad={() => setOtherAppReady(true)}
            className="w-full h-full border-0 block bg-[var(--canvas)]"
            allow="camera; microphone; autoplay; clipboard-write"
          />
        </div>
      )}

      {/* Draggable & Edge-Docking Global Spinning Vinyl Player (hidden when inside MusicMG or when Music Widget is visible!) */}
      <GlobalVinylPlayer
        activeAppId={activeAppId}
        musicWidgetVisible={
          !activeAppId &&
          tab === 'apps' &&
          (isMobileViewport && mobileCompact
            ? (settings.mobile_layout || []).some(
                (it) =>
                  it.type === 'widget' &&
                  (it.widgetType === 'app-music' || it.type === 'app-music') &&
                  Number(it.page || 0) === mobilePage
              ) ||
              (settings.desktop_widgets || []).some(
                (w) =>
                  (w.widgetType === 'app-music' || w.type === 'app-music') &&
                  Number(w.page || 0) === mobilePage
              )
            : (settings.desktop_widgets || []).some(
                (w) => w.widgetType === 'app-music' || w.type === 'app-music'
              ))
        }
        musicIframeRef={musicIframeRef}
        onOpenMusicApp={() => {
          const music = plugins.find((p) => p.id === 'musicmg')
          if (music) void openPlugin(music)
        }}
        onCloseMusicSession={() => setMusicSession(null)}
      />

      {/* Toast */}
      {toast && (
        <div
          className="fixed bottom-20 md:bottom-6 left-1/2 -translate-x-1/2 z-50 px-4 py-2 rounded-full text-xs font-medium shadow-lg"
          style={{ backgroundColor: 'var(--ink)', color: 'var(--canvas)' }}
        >
          {toast}
        </div>
      )}
    </div>
  )
}
