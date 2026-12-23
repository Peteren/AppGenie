import React, { useState } from 'react'
import { X, FolderSearch, Plus, CheckCircle2, AlertTriangle, XCircle, ShieldCheck, Upload } from 'lucide-react'
import { api } from '../api'

function ValidationReport({ report }) {
  if (!report) return null
  return (
    <div className="ui-subtle rounded-2xl p-4 space-y-2.5">
      <div className="flex items-center gap-2 text-sm font-semibold">
        {report.valid ? (
          <CheckCircle2 size={17} style={{ color: 'var(--success)' }} />
        ) : (
          <XCircle size={17} style={{ color: 'var(--danger)' }} />
        )}
        <span>{report.summary}</span>
      </div>

      {report.plugin && (
        <div className="text-xs px-3 py-2 rounded-xl" style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}>
          <div className="font-semibold">{report.plugin.name}（{report.plugin.id}） · v{report.plugin.version}</div>
          <div className="mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
            端口：{report.plugin.server?.port} · {report.plugin.description || '暂无简介'}
          </div>
        </div>
      )}

      <div className="space-y-1.5 pt-1">
        {(report.checks || []).map((c, idx) => (
          <div key={idx} className="flex items-start gap-2 text-xs">
            {c.status === 'pass' && <CheckCircle2 size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--success)' }} />}
            {c.status === 'warn' && <AlertTriangle size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--warn)' }} />}
            {c.status === 'fail' && <XCircle size={14} className="shrink-0 mt-0.5" style={{ color: 'var(--danger)' }} />}
            <div className="min-w-0">
              <span className="font-medium">{c.label}：</span>
              <span style={{ color: 'var(--ink-secondary)' }}>{c.message}</span>
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

export default function InstallPluginModal({ open, onClose, onInstalled }) {
  const [mode, setMode] = useState('manifest') // manifest | zip | manual
  const [manifestDir, setManifestDir] = useState('')
  const [zipFileName, setZipFileName] = useState('')
  const [zipDataUrl, setZipDataUrl] = useState('')
  const [report, setReport] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const [manual, setManual] = useState({
    id: '',
    name: '',
    short_name: '',
    description: '',
    accent_color: '#4F46E5',
    icon: 'wrench',
    project_dir: '',
    data_dir: '',
    command: '',
    args: '-m uvicorn app.main:app --host {host} --port {port}',
    cwd: '',
    port: 8800,
    health_path: '/api/health',
  })

  if (!open) return null

  const buildManualPayload = () => ({
    plugin: {
      id: manual.id.trim().toLowerCase(),
      name: manual.name.trim(),
      short_name: manual.short_name.trim() || manual.name.trim(),
      description: manual.description.trim(),
      version: '1.0.0',
      icon: manual.icon,
      accent_color: manual.accent_color,
      category: 'tool',
      project_dir: manual.project_dir.trim(),
      data_dir: manual.data_dir.trim(),
      enabled: true,
      auto_start: false,
      capabilities: ['mobile-web', 'lan-access', 'theme-sync'],
      server: {
        command: manual.command.trim(),
        args: manual.args.trim().split(/\s+/).filter(Boolean),
        cwd: manual.cwd.trim() || manual.project_dir.trim(),
        env: {},
        port: Number(manual.port) || 8800,
        host: '0.0.0.0',
        health_path: manual.health_path.trim() || '/api/health',
        desktop_path: '/',
        mobile_path: '/',
        extra_links: [],
      },
    },
  })

  const handleDiscover = async () => {
    setError('')
    setReport(null)
    if (!manifestDir.trim()) {
      setError('请输入工具项目根目录路径（包含 toolbox.json）')
      return
    }
    setBusy(true)
    try {
      const res = await api.discoverPlugin(manifestDir.trim())
      setReport(res)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const handleValidateManual = async () => {
    setError('')
    setReport(null)
    setBusy(true)
    try {
      const res = await api.validatePlugin(buildManualPayload())
      setReport(res)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const handleInstallZip = async () => {
    if (!zipDataUrl) {
      setError('请先选择一个包含 toolbox.json 的工具 ZIP 压缩包')
      return
    }
    setBusy(true)
    setError('')
    try {
      await api.installPluginZip(zipDataUrl)
      setZipFileName('')
      setZipDataUrl('')
      onInstalled()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const handleInstallManifest = async () => {
    if (!report?.valid) return
    setBusy(true)
    setError('')
    try {
      await api.installPlugin({ manifest_dir: manifestDir.trim() })
      onInstalled()
      onClose()
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const handleInstallManual = async (e) => {
    e.preventDefault()
    setError('')
    setBusy(true)
    try {
      const payload = buildManualPayload()
      const check = await api.validatePlugin(payload)
      setReport(check)
      if (!check.valid) {
        setBusy(false)
        return
      }
      await api.installPlugin(payload)
      onInstalled()
      onClose()
    } catch (err) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="ui-card w-full max-w-xl max-h-[88vh] overflow-auto p-5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-base font-semibold m-0">安装 / 注册新工具插件</h3>
            <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
              导入前将自动执行目录结构、清单字段、启动命令与端口冲突可用性校验
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg cursor-pointer" style={{ color: 'var(--ink-secondary)' }}>
            <X size={18} />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-1.5 mb-4 p-1 rounded-xl" style={{ backgroundColor: 'var(--surface-subtle)' }}>
          <button
            onClick={() => { setMode('manifest'); setError(''); setReport(null) }}
            className="py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer transition"
            style={{
              backgroundColor: mode === 'manifest' ? 'var(--surface)' : 'transparent',
              color: mode === 'manifest' ? 'var(--ink)' : 'var(--ink-secondary)',
            }}
          >
            扫描本地目录
          </button>
          <button
            onClick={() => { setMode('zip'); setError(''); setReport(null) }}
            className="py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer transition"
            style={{
              backgroundColor: mode === 'zip' ? 'var(--surface)' : 'transparent',
              color: mode === 'zip' ? 'var(--ink)' : 'var(--ink-secondary)',
            }}
          >
            上传 ZIP 包
          </button>
          <button
            onClick={() => { setMode('manual'); setError(''); setReport(null) }}
            className="py-1.5 px-2 rounded-lg text-xs font-medium cursor-pointer transition"
            style={{
              backgroundColor: mode === 'manual' ? 'var(--surface)' : 'transparent',
              color: mode === 'manual' ? 'var(--ink)' : 'var(--ink-secondary)',
            }}
          >
            手动填写
          </button>
        </div>

        {error && (
          <div
            className="mb-3 px-3 py-2 rounded-xl text-xs"
            style={{ backgroundColor: 'var(--danger-soft)', color: 'var(--danger)' }}
          >
            {error}
          </div>
        )}

        {mode === 'manifest' ? (
          <div className="space-y-4">
            <div>
              <label className="block text-xs font-medium mb-1.5" style={{ color: 'var(--ink-secondary)' }}>
                工具根目录路径（需包含 toolbox.json 清单）
              </label>
              <div className="flex gap-2">
                <input
                  className="ui-input flex-1"
                  placeholder="例如：C:\Users\YourName\Desktop\MyNewTool"
                  value={manifestDir}
                  onChange={(e) => setManifestDir(e.target.value)}
                />
                <button
                  onClick={handleDiscover}
                  disabled={busy}
                  className="px-3.5 py-2 rounded-xl text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer shrink-0"
                  style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                >
                  <FolderSearch size={15} /> 扫描并校验
                </button>
              </div>
            </div>

            <ValidationReport report={report} />

            {report && (
              <div className="flex justify-end gap-2">
                <button
                  onClick={onClose}
                  className="px-4 py-2 rounded-xl text-xs cursor-pointer"
                  style={{ backgroundColor: 'var(--surface-subtle)' }}
                >
                  取消
                </button>
                <button
                  onClick={handleInstallManifest}
                  disabled={busy || !report.valid}
                  className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                  style={{ backgroundColor: 'var(--success)', color: '#fff' }}
                >
                  <Plus size={15} /> 确认安装到工具箱
                </button>
              </div>
            )}
          </div>
        ) : mode === 'zip' ? (
          <div className="space-y-4">
            <div className="ui-subtle rounded-2xl p-4 space-y-3 text-xs">
              <div style={{ color: 'var(--ink-secondary)' }} className="leading-relaxed">
                支持直接上传由许愿池导出的小工具 <code className="font-mono">.zip</code> 包，或任意包含 <code className="font-mono">toolbox.json</code> 的工具压缩包。工具箱会自动解压、分配空闲端口、执行可用性校验并注册上线。
              </div>
              <label
                className="flex flex-col items-center justify-center gap-2 py-6 px-4 rounded-xl border border-dashed cursor-pointer transition hover:opacity-90"
                style={{ borderColor: 'var(--border-strong)', backgroundColor: 'var(--surface)' }}
              >
                <Upload size={22} style={{ color: 'var(--accent)' }} />
                <div className="font-semibold text-sm">
                  {zipFileName || '点击选择工具 .zip 压缩包'}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--ink-muted)' }}>
                  最大支持 50MB · 自动适配本机 Python 环境
                </div>
                <input
                  type="file"
                  accept=".zip,application/zip"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0]
                    if (!f) return
                    setError('')
                    setZipFileName(f.name)
                    const reader = new FileReader()
                    reader.onload = () => setZipDataUrl(String(reader.result || ''))
                    reader.readAsDataURL(f)
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
            <div className="flex justify-end gap-2">
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-xs cursor-pointer"
                style={{ backgroundColor: 'var(--surface-subtle)' }}
              >
                取消
              </button>
              <button
                onClick={handleInstallZip}
                disabled={busy || !zipDataUrl}
                className="px-4 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
                style={{ backgroundColor: 'var(--success)', color: '#fff' }}
              >
                <Upload size={14} /> {busy ? '正在解压校验...' : '解压并安装到工具箱'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleInstallManual} className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1" style={{ color: 'var(--ink-secondary)' }}>唯一 ID（小写字母/数字）*</label>
                <input className="ui-input w-full" placeholder="mytool" value={manual.id} onChange={(e) => setManual({ ...manual, id: e.target.value })} />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--ink-secondary)' }}>显示名称 *</label>
                <input className="ui-input w-full" placeholder="我的新工具" value={manual.name} onChange={(e) => setManual({ ...manual, name: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block mb-1" style={{ color: 'var(--ink-secondary)' }}>简介</label>
              <input className="ui-input w-full" value={manual.description} onChange={(e) => setManual({ ...manual, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block mb-1" style={{ color: 'var(--ink-secondary)' }}>项目目录 *</label>
                <input className="ui-input w-full" placeholder="C:\Users\YourName\Desktop\..." value={manual.project_dir} onChange={(e) => setManual({ ...manual, project_dir: e.target.value })} />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--ink-secondary)' }}>数据目录（可选）</label>
                <input className="ui-input w-full" value={manual.data_dir} onChange={(e) => setManual({ ...manual, data_dir: e.target.value })} />
              </div>
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div className="col-span-2">
                <label className="block mb-1" style={{ color: 'var(--ink-secondary)' }}>启动程序 *</label>
                <input className="ui-input w-full" placeholder="C:\...\ .venv\Scripts\python.exe" value={manual.command} onChange={(e) => setManual({ ...manual, command: e.target.value })} />
              </div>
              <div>
                <label className="block mb-1" style={{ color: 'var(--ink-secondary)' }}>端口 *</label>
                <input type="number" className="ui-input w-full" value={manual.port} onChange={(e) => setManual({ ...manual, port: e.target.value })} />
              </div>
            </div>
            <div>
              <label className="block mb-1" style={{ color: 'var(--ink-secondary)' }}>启动参数（空格分隔，支持 {'{host}'} / {'{port}'}）</label>
              <input className="ui-input w-full font-mono" value={manual.args} onChange={(e) => setManual({ ...manual, args: e.target.value })} />
            </div>

            <ValidationReport report={report} />

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={handleValidateManual}
                disabled={busy}
                className="px-3.5 py-2 rounded-xl font-medium inline-flex items-center gap-1.5 cursor-pointer"
                style={{ backgroundColor: 'var(--surface-subtle)', color: 'var(--ink)' }}
              >
                <ShieldCheck size={14} /> 预先校验
              </button>
              <button type="button" onClick={onClose} className="px-4 py-2 rounded-xl cursor-pointer" style={{ backgroundColor: 'var(--surface-subtle)' }}>
                取消
              </button>
              <button type="submit" disabled={busy} className="px-4 py-2 rounded-xl font-semibold cursor-pointer" style={{ backgroundColor: 'var(--accent)', color: '#fff' }}>
                校验并安装
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
