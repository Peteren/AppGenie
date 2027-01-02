let _iconBust = (() => {
  try {
    return localStorage.getItem('appgenie_icon_bust') || ''
  } catch {
    return ''
  }
})()

async function req(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  })
  if (!res.ok) {
    let msg = `请求失败 (${res.status})`
    try {
      const body = await res.json()
      if (body?.detail) msg = typeof body.detail === 'string' ? body.detail : JSON.stringify(body.detail)
    } catch {}
    throw new Error(msg)
  }
  return res.json()
}

export const api = {
  systemInfo: () => req('/tb-api/system/info'),
  getSettings: () => req('/tb-api/settings'),
  updateSettings: (data) => req('/tb-api/settings', { method: 'PATCH', body: JSON.stringify(data) }),
  listPlugins: () => req('/tb-api/plugins'),
  discoverPlugin: (manifest_dir) => req('/tb-api/plugins/discover', { method: 'POST', body: JSON.stringify({ manifest_dir }) }),
  validatePlugin: (payload) => req('/tb-api/plugins/validate', { method: 'POST', body: JSON.stringify(payload) }),
  installPlugin: (payload) => req('/tb-api/plugins/install', { method: 'POST', body: JSON.stringify(payload) }),
  installPluginZip: (data_url) => req('/tb-api/plugins/install-zip', { method: 'POST', body: JSON.stringify({ data_url }) }),
  updatePlugin: (id, data) => req(`/tb-api/plugins/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  uninstallPlugin: (id) => req(`/tb-api/plugins/${id}`, { method: 'DELETE' }),
  startPlugin: (id) => req(`/tb-api/plugins/${id}/start`, { method: 'POST' }),
  stopPlugin: (id) => req(`/tb-api/plugins/${id}/stop`, { method: 'POST' }),
  restartPlugin: (id) => req(`/tb-api/plugins/${id}/restart`, { method: 'POST' }),
  startAll: () => req('/tb-api/plugins/start-all', { method: 'POST' }),
  stopAll: () => req('/tb-api/plugins/stop-all', { method: 'POST' }),
  getLogs: (id, limit = 150) => req(`/tb-api/plugins/${id}/logs?limit=${limit}`),
  openWindow: (id) => req(`/tb-api/plugins/${id}/open-window`, { method: 'POST' }),
  openFolder: (id, target = 'project') => req(`/tb-api/plugins/${id}/open-folder?target=${target}`, { method: 'POST' }),
  enableTunnel: () => req('/tb-api/tunnel/enable', { method: 'POST' }),
  restartTunnel: () => req('/tb-api/tunnel/restart', { method: 'POST' }),
  probeTunnel: () => req('/tb-api/tunnel/probe'),
  disableTunnel: () => req('/tb-api/tunnel/disable', { method: 'POST' }),
  uploadWallpaper: (data_url, scope = 'mobile') => req('/tb-api/settings/wallpaper', { method: 'POST', body: JSON.stringify({ data_url, scope }) }),
  clearWallpaper: (scope = 'mobile') => req(`/tb-api/settings/wallpaper?scope=${encodeURIComponent(scope)}`, { method: 'DELETE' }),
  wallpaperUrl: (ver, scope = 'mobile') => (ver ? `/tb-api/wallpaper?scope=${encodeURIComponent(scope)}&v=${encodeURIComponent(ver)}` : ''),
  bumpIconBust: () => {
    _iconBust = String(Date.now())
    try {
      localStorage.setItem('appgenie_icon_bust', _iconBust)
    } catch {}
    return _iconBust
  },
  pluginIconUrl: (id, ver = '') => {
    const token = [ver, _iconBust].filter(Boolean).join('_')
    return `/tb-api/plugins/${encodeURIComponent(id)}/icon${token ? `?v=${encodeURIComponent(token)}` : ''}`
  },
  pluginApiUrl: (id, subpath) => `/tb-api/plugin-api/${encodeURIComponent(id)}/${String(subpath || '').replace(/^\/+/, '')}`,
  listWishes: () => req('/tb-api/wishes'),
  getWishUsage: (refresh = false) => req(`/tb-api/wishes/usage?refresh=${refresh ? 'true' : 'false'}`),
  getWishModels: (refresh = false) => req(`/tb-api/wishes/models?refresh=${refresh ? 'true' : 'false'}`),
  getWishLogs: (id) => req(`/tb-api/wishes/${encodeURIComponent(id)}/logs`),
  downloadWishLogsUrl: (id) => `/tb-api/wishes/${encodeURIComponent(id)}/logs/download`,
  createWish: (payload) => req('/tb-api/wishes', { method: 'POST', body: JSON.stringify(payload) }),
  iterateWish: (id, payload) => req(`/tb-api/wishes/${encodeURIComponent(id)}/iterate`, { method: 'POST', body: JSON.stringify(payload) }),
  generateWishWidget: (id, payload) => req(`/tb-api/wishes/${encodeURIComponent(id)}/widget`, { method: 'POST', body: JSON.stringify(payload || {}) }),
  removeWishWidget: (id) => req(`/tb-api/wishes/${encodeURIComponent(id)}/widget`, { method: 'DELETE' }),
  cancelWish: (id) => req(`/tb-api/wishes/${encodeURIComponent(id)}/cancel`, { method: 'POST' }),
  recoverWish: (id) => req(`/tb-api/wishes/${encodeURIComponent(id)}/recover`, { method: 'POST' }),
  retryWish: (id) => req(`/tb-api/wishes/${encodeURIComponent(id)}/retry`, { method: 'POST' }),
  ensureWishForPlugin: (id) => req(`/tb-api/plugins/${encodeURIComponent(id)}/ensure-wish`, { method: 'POST' }),
  analyzePersonalHabits: (use_ai = true) =>
    req('/tb-api/settings/habits/analyze', { method: 'POST', body: JSON.stringify({ use_ai }) }),
  listWishVersions: (id) => req(`/tb-api/wishes/${encodeURIComponent(id)}/versions`),
  rollbackWish: (id, target_version = null) =>
    req(`/tb-api/wishes/${encodeURIComponent(id)}/rollback`, {
      method: 'POST',
      body: JSON.stringify(target_version != null ? { target_version } : {}),
    }),
  autofixWish: (id) => req(`/tb-api/wishes/${encodeURIComponent(id)}/autofix`, { method: 'POST' }),
  customizeWish: (id, payload) => req(`/tb-api/wishes/${encodeURIComponent(id)}/customize`, { method: 'POST', body: JSON.stringify(payload) }),
  exportWishZipUrl: (id) => `/tb-api/wishes/${encodeURIComponent(id)}/export-zip`,
  exportWishDataUrl: (id) => `/tb-api/wishes/${encodeURIComponent(id)}/export-data`,
  resetWishData: (id) => req(`/tb-api/wishes/${encodeURIComponent(id)}/reset-data`, { method: 'POST' }),
  deleteWish: (id, purge = false) => req(`/tb-api/wishes/${encodeURIComponent(id)}?purge=${purge ? 'true' : 'false'}`, { method: 'DELETE' }),
  getAutostart: () => req('/tb-api/system/autostart'),
  setAutostart: (enabled) => req('/tb-api/system/autostart', { method: 'POST', body: JSON.stringify({ enabled }) }),
  backupZipUrl: () => '/tb-api/system/backup-zip',
  restoreBackupZip: (data_url) => req('/tb-api/system/restore-zip', { method: 'POST', body: JSON.stringify({ data_url }) }),
  qrUrl: (targetUrl) => `/tb-api/qr?url=${encodeURIComponent(targetUrl)}`,
  async downloadFile(url, fallbackFilename = 'download.zip') {
    const res = await fetch(url, { credentials: 'same-origin' })
    if (!res.ok) {
      let msg = `导出失败 (${res.status})`
      try {
        const j = await res.json()
        if (j?.detail) msg = j.detail
      } catch {}
      throw new Error(msg)
    }
    const cd = res.headers.get('content-disposition') || ''
    const m = cd.match(/filename\*?=(?:UTF-8''|")?([^";\r\n]+)"?/i)
    const filename = m ? decodeURIComponent(m[1].trim()) : fallbackFilename
    const blob = await res.blob()
    const blobUrl = URL.createObjectURL(blob)
    const a = document.createElement('a')
    a.href = blobUrl
    a.download = filename
    a.rel = 'noopener'
    a.style.display = 'none'
    document.body.appendChild(a)
    a.click()
    a.remove()
    setTimeout(() => URL.revokeObjectURL(blobUrl), 15000)
  },
}
