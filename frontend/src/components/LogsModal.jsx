import React, { useEffect, useRef, useState } from 'react'
import { X, RefreshCw, Terminal } from 'lucide-react'
import { api } from '../api'

export default function LogsModal({ plugin, onClose }) {
  const [logs, setLogs] = useState([])
  const [loading, setLoading] = useState(false)
  const endRef = useRef(null)

  const fetchLogs = async () => {
    if (!plugin) return
    setLoading(true)
    try {
      const res = await api.getLogs(plugin.id, 200)
      setLogs(res.logs || [])
    } catch {
      // ignore
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    if (!plugin) return
    fetchLogs()
    const timer = setInterval(fetchLogs, 2000)
    return () => clearInterval(timer)
  }, [plugin?.id])

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [logs.length])

  if (!plugin) return null

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="ui-card w-full max-w-3xl max-h-[82vh] flex flex-col overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div
          className="px-5 py-3.5 flex items-center justify-between border-b"
          style={{ borderColor: 'var(--border)' }}
        >
          <div className="flex items-center gap-2.5">
            <Terminal size={18} style={{ color: plugin.accent_color }} />
            <div>
              <div className="font-semibold text-sm">{plugin.name} · 服务运行日志</div>
              <div className="text-xs" style={{ color: 'var(--ink-secondary)' }}>
                端口 {plugin.server.port} · 每 2 秒自动刷新
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={fetchLogs}
              className="px-2.5 py-1.5 rounded-lg text-xs inline-flex items-center gap-1 cursor-pointer"
              style={{ backgroundColor: 'var(--surface-subtle)', border: '1px solid var(--border)' }}
            >
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> 刷新
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg cursor-pointer"
              style={{ color: 'var(--ink-secondary)' }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-auto p-4 font-mono text-xs leading-relaxed bg-[#11131A] text-[#D8DEE9]">
          {logs.length === 0 ? (
            <div className="text-slate-400 py-8 text-center">
              暂无日志输出（服务启动后将在此实时显示）
            </div>
          ) : (
            logs.map((line, i) => (
              <div key={i} className="whitespace-pre-wrap break-all py-0.5">
                {line}
              </div>
            ))
          )}
          <div ref={endRef} />
        </div>
      </div>
    </div>
  )
}
