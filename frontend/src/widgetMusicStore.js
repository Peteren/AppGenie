import { api } from './api'

/**
 * Persistent background audio engine for the Desktop Music Widget.
 * Keeps playing seamlessly when swiping to another screen, switching tabs, or opening other tools,
 * and exposes the exact same controller interface as MusicMG's __MUSICMG_LIVE__ for GlobalVinylPlayer!
 */
class WidgetMusicStore {
  constructor() {
    this.audio = new Audio()
    this.pluginId = 'musicmg'
    this.playlists = []
    this.selectedPlaylist = ''
    this.tracks = []
    this.currentTrack = null
    this.history = []
    this.historyIdx = -1
    this.playing = false
    this.loading = false
    this.error = ''
    this.coverUrl = ''
    this.listeners = new Set()

    this.audio.addEventListener('play', () => {
      this.playing = true
      // Mutual exclusion: pause MusicMG iframe player if it is also playing
      try { window.__MYAPPMG_PAUSE_IFRAME_MUSIC__?.() } catch {}
      this._emit()
    })
    this.audio.addEventListener('pause', () => {
      this.playing = false
      this._emit()
    })
    this.audio.addEventListener('ended', () => {
      void this.next()
    })
    this.audio.addEventListener('timeupdate', () => {
      this._emit()
    })
  }

  subscribe(fn) {
    this.listeners.add(fn)
    return () => this.listeners.delete(fn)
  }

  _emit() {
    for (const fn of this.listeners) {
      try { fn() } catch {}
    }
  }

  async loadPlaylists(pluginId = 'musicmg') {
    this.pluginId = pluginId
    try {
      const r = await fetch(api.pluginApiUrl(pluginId, 'api/playlists'))
      if (!r.ok) return
      const d = await r.json()
      this.playlists = Array.isArray(d) ? d : (d.playlists || d.items || [])
      this._emit()
    } catch {}
  }

  setSelectedPlaylist(val) {
    this.selectedPlaylist = val
    this.tracks = []
    this._emit()
  }

  async _ensureTracks() {
    if (this.tracks.length) return this.tracks
    this.loading = true
    this.error = ''
    this._emit()
    try {
      const qs = this.selectedPlaylist
        ? `?playlist_id=${encodeURIComponent(this.selectedPlaylist)}&page=1&page_size=200`
        : '?page=1&page_size=200'
      const r = await fetch(api.pluginApiUrl(this.pluginId, `api/tracks${qs}`))
      if (!r.ok) {
        this.error = `曲库读取失败 (${r.status})`
        return []
      }
      const d = await r.json()
      const list = Array.isArray(d) ? d : (d.items || d.tracks || d.rows || [])
      if (!list.length) this.error = '当前列表暂无歌曲'
      this.tracks = list
      return list
    } catch {
      this.error = '无法连接音乐服务'
      return []
    } finally {
      this.loading = false
      this._emit()
    }
  }

  _resolveCoverUrl(track) {
    if (!track) return ''
    return api.pluginApiUrl(this.pluginId, `api/tracks/${track.id}/cover/new`)
  }

  playTrack(track, pushHistory = true) {
    if (!track) return
    this.error = ''
    this.currentTrack = track
    this.coverUrl = this._resolveCoverUrl(track)
    // Probe /cover/new vs /cover/orig so GlobalVinylPlayer also gets a guaranteed working cover URL
    const probe = new Image()
    probe.onerror = () => {
      if (this.currentTrack?.id === track.id) {
        this.coverUrl = api.pluginApiUrl(this.pluginId, `api/tracks/${track.id}/cover/orig`)
        this._emit()
      }
    }
    probe.src = this.coverUrl

    if (pushHistory) {
      const hist = this.history.slice(0, this.historyIdx + 1)
      hist.push(track)
      if (hist.length > 50) hist.shift()
      this.history = hist
      this.historyIdx = hist.length - 1
    }
    this.audio.src = api.pluginApiUrl(this.pluginId, `api/tracks/${track.id}/audio`)
    this.audio.load()
    this.audio.play().then(() => {
      this.playing = true
      this._emit()
    }).catch(() => {
      this.playing = false
      this.error = '请再点一次播放键'
      this._emit()
    })
    this._emit()
  }

  async next() {
    if (this.historyIdx < this.history.length - 1) {
      this.historyIdx += 1
      this.playTrack(this.history[this.historyIdx], false)
      return
    }
    const list = await this._ensureTracks()
    if (!list.length) return
    let pick = list[Math.floor(Math.random() * list.length)]
    if (list.length > 1 && this.currentTrack && pick.id === this.currentTrack.id) {
      pick = list[(list.findIndex((t) => t.id === pick.id) + 1) % list.length]
    }
    this.playTrack(pick, true)
  }

  prev() {
    if (this.historyIdx > 0) {
      this.historyIdx -= 1
      this.playTrack(this.history[this.historyIdx], false)
    } else if (this.audio) {
      this.audio.currentTime = 0
    }
  }

  toggle() {
    if (!this.currentTrack) {
      void this.next()
      return
    }
    if (this.audio.paused) {
      this.audio.play().catch(() => {})
    } else {
      this.audio.pause()
    }
  }

  seek(sec) {
    if (isFinite(sec)) this.audio.currentTime = sec
  }

  stop() {
    this.audio.pause()
    this.audio.removeAttribute('src')
    this.audio.load()
    this.currentTrack = null
    this.coverUrl = ''
    this.playing = false
    this._emit()
  }

  getState() {
    const t = this.currentTrack
    const title = t
      ? (t.new_title || t.orig_title || t.title || t.file_name || '未知曲目')
      : '未播放'
    const artist = t
      ? (t.new_artist || t.orig_artist || t.new_album_artist || t.orig_album_artist || t.artist || '本地音乐库')
      : ''
    return {
      hasTrack: Boolean(t),
      playing: Boolean(t && !this.audio.paused && !this.audio.ended),
      title,
      artist,
      coverUrl: this.coverUrl,
      currentTime: this.audio.currentTime || 0,
      duration: this.audio.duration || 0,
    }
  }
}

export const widgetMusic = new WidgetMusicStore()
if (typeof window !== 'undefined') {
  window.__MYAPPMG_WIDGET_MUSIC__ = widgetMusic
}
