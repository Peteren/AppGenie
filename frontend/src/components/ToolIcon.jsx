import React, { useEffect, useState } from 'react'
import {
  BookOpen,
  Music,
  Sprout,
  Box,
  Terminal,
  Database,
  Globe,
  Wrench,
  Sparkles,
  Camera,
  Folder,
} from 'lucide-react'
import { api } from '../api'

const ICON_MAP = {
  'book-open': BookOpen,
  music: Music,
  sprout: Sprout,
  box: Box,
  terminal: Terminal,
  database: Database,
  globe: Globe,
  wrench: Wrench,
  sparkles: Sparkles,
  camera: Camera,
  folder: Folder,
}

export default function ToolIcon({
  pluginId = '',
  name = 'box',
  color = '#4F46E5',
  size = 22,
  offline = false,
  frameless = false,
  iconVer = '',
  className = '',
}) {
  const [imgFailed, setImgFailed] = useState(false)
  useEffect(() => {
    setImgFailed(false)
  }, [pluginId, iconVer])
  const Icon = ICON_MAP[name] || Box
  const dim = frameless ? size : size + 22
  const filterStyle = offline ? 'grayscale(100%) opacity(0.62)' : 'none'

  if (pluginId && !imgFailed) {
    return (
      <div
        className={`inline-flex items-center justify-center shrink-0 overflow-hidden transition-all duration-200 select-none ${
          frameless ? 'rounded-[22%]' : 'rounded-2xl'
        } ${className}`}
        style={{
          width: dim,
          height: dim,
          WebkitTouchCallout: 'none',
          WebkitUserSelect: 'none',
          userSelect: 'none',
          filter: frameless
            ? `${offline ? 'grayscale(100%) opacity(0.62) ' : ''}drop-shadow(0 8px 16px rgba(0, 0, 0, 0.28))`
            : filterStyle,
        }}
      >
        <img
          src={api.pluginIconUrl(pluginId, iconVer)}
          alt={name}
          onError={() => setImgFailed(true)}
          className="w-full h-full object-cover block pointer-events-none select-none"
          style={{ WebkitTouchCallout: 'none', WebkitUserDrag: 'none' }}
          draggable={false}
        />
      </div>
    )
  }

  return (
    <div
      className={`inline-flex items-center justify-center rounded-2xl shrink-0 transition-all duration-200 ${className}`}
      style={{
        width: dim,
        height: dim,
        backgroundColor: `${color}1A`,
        color: color,
        border: `1px solid ${color}33`,
        filter: frameless
          ? `${offline ? 'grayscale(100%) opacity(0.62) ' : ''}drop-shadow(0 8px 16px rgba(0, 0, 0, 0.25))`
          : filterStyle,
      }}
    >
      <Icon size={frameless ? Math.round(size * 0.5) : size} strokeWidth={2} />
    </div>
  )
}
