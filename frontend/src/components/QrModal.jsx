import React, { useState } from 'react'
import { X, Copy, Check, ExternalLink, Smartphone } from 'lucide-react'
import { api } from '../api'

export default function QrModal({ open, onClose, title, subtitle, url, extraLinks = [] }) {
  const [copied, setCopied] = useState('')
  if (!open || !url) return null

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
    setCopied(text)
    setTimeout(() => setCopied(''), 1800)
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/45 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="ui-card w-full max-w-sm p-5 relative"
        onClick={(e) => e.stopPropagation()}
      >
        <button
          onClick={onClose}
          className="absolute right-4 top-4 p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
          style={{ color: 'var(--ink-secondary)' }}
          aria-label="关闭"
        >
          <X size={18} />
        </button>

        <div className="flex items-center gap-2.5 mb-3">
          <div
            className="w-9 h-9 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            <Smartphone size={18} />
          </div>
          <div>
            <h3 className="font-semibold text-base m-0">{title}</h3>
            {subtitle && (
              <p className="text-xs m-0 mt-0.5" style={{ color: 'var(--ink-secondary)' }}>
                {subtitle}
              </p>
            )}
          </div>
        </div>

        <div className="flex flex-col items-center my-4">
          <div className="p-3 rounded-2xl bg-[#FCFAF6] border border-[#E5DEC9] shadow-xs">
            <img
              src={api.qrUrl(url)}
              alt="局域网访问二维码"
              className="w-52 h-52 block rounded-lg"
            />
          </div>
          <p className="text-xs mt-3 text-center" style={{ color: 'var(--ink-secondary)' }}>
            确保手机与电脑连接在同一个 Wi-Fi / 局域网中，用手机相机或浏览器扫码即可访问
          </p>
        </div>

        <div
          className="ui-subtle rounded-xl px-3 py-2 flex items-center gap-2 text-xs font-mono break-all"
        >
          <span className="flex-1 select-all">{url}</span>
          <button
            onClick={() => copyText(url)}
            className="px-2.5 py-1 rounded-lg text-xs font-sans font-medium shrink-0 cursor-pointer"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
          >
            {copied === url ? <span className="inline-flex items-center gap-1"><Check size={13} />已复制</span> : <span className="inline-flex items-center gap-1"><Copy size={13} />复制</span>}
          </button>
        </div>

        {extraLinks.length > 0 && (
          <div className="mt-3 space-y-1.5">
            <div className="text-xs font-medium" style={{ color: 'var(--ink-secondary)' }}>
              快捷入口
            </div>
            {extraLinks.map((item) => (
              <div
                key={item.path}
                className="ui-subtle rounded-xl px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <span className="font-medium">{item.label}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => copyText(item.lan_url)}
                    className="px-2 py-1 rounded-md hover:opacity-80 cursor-pointer"
                    style={{ backgroundColor: 'var(--surface)', border: '1px solid var(--border)' }}
                  >
                    {copied === item.lan_url ? '已复制' : '复制'}
                  </button>
                  <a
                    href={item.lan_url}
                    target="_blank"
                    rel="noreferrer"
                    className="px-2 py-1 rounded-md inline-flex items-center gap-1"
                    style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                  >
                    打开 <ExternalLink size={12} />
                  </a>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}
