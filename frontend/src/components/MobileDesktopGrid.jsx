import React, { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Check, Plus, SlidersHorizontal, X } from 'lucide-react'
import ToolIcon from './ToolIcon'
import { DesktopWidgetCard, WIDGET_SIZES } from './DesktopWidgets'

const GRID_COLS = 4
const DEFAULT_ROWS = 7
const ROW_HEIGHT = 78
const GAP_X = 10
const GAP_Y = 12

function getItemDims(entry) {
  if (entry.type === 'widget') {
    const spec = WIDGET_SIZES.find((s) => s.id === entry.size) || WIDGET_SIZES[1]
    return { w: spec.cols, h: spec.rows }
  }
  return { w: 1, h: 1 }
}

function rectsOverlap(a, b) {
  return !(
    a.col + a.w <= b.col ||
    b.col + b.w <= a.col ||
    a.row + a.h <= b.row ||
    b.row + b.h <= a.row
  )
}

function entryKey(entry) {
  return `${entry.type}:${entry.id}`
}

/**
 * Find the first free (col, row) on a page that fits (w, h), optionally starting from minRow.
 */
function findFreeSpot(occupied, w, h, startRow = 0, maxRows = 12) {
  const canPlace = (c, r) => {
    if (c < 0 || r < 0 || c + w > GRID_COLS) return false
    for (let rr = r; rr < r + h; rr++) {
      for (let cc = c; cc < c + w; cc++) {
        if (occupied.has(`${cc},${rr}`)) return false
      }
    }
    return true
  }

  for (let r = Math.max(0, startRow); r < maxRows; r++) {
    for (let c = 0; c <= GRID_COLS - w; c++) {
      if (canPlace(c, r)) return { col: c, row: r }
    }
  }
  if (startRow > 0) {
    for (let r = 0; r < startRow; r++) {
      for (let c = 0; c <= GRID_COLS - w; c++) {
        if (canPlace(c, r)) return { col: c, row: r }
      }
    }
  }
  return { col: 0, row: maxRows }
}

function markOccupied(occupied, col, row, w, h) {
  for (let r = row; r < row + h; r++) {
    for (let c = col; c < col + w; c++) {
      occupied.add(`${c},${r}`)
    }
  }
}

/**
 * Pin anchorKey at its exact (col, row) on `page`, keep non-overlapping items untouched,
 * and smoothly push only colliding items to the nearest free cell (preferring right below anchor).
 */
function resolvePageCollisions(allItems, page, anchorKey) {
  const pageItems = allItems.filter((it) => Number(it.page || 0) === page)
  const anchor = pageItems.find((it) => entryKey(it) === anchorKey)
  if (!anchor) return allItems

  const anchorDims = getItemDims(anchor)
  const aCol = Math.max(0, Math.min(GRID_COLS - anchorDims.w, Number(anchor.col || 0)))
  const aRow = Math.max(0, Number(anchor.row || 0))
  const aBox = { col: aCol, row: aRow, w: anchorDims.w, h: anchorDims.h }

  const occupied = new Set()
  markOccupied(occupied, aCol, aRow, anchorDims.w, anchorDims.h)

  const placedMap = new Map()
  placedMap.set(anchorKey, { col: aCol, row: aRow })

  const others = pageItems
    .filter((it) => entryKey(it) !== anchorKey)
    .sort((x, y) => Number(x.row || 0) - Number(y.row || 0) || Number(x.col || 0) - Number(y.col || 0))

  const colliding = []
  for (const it of others) {
    const k = entryKey(it)
    const { w, h } = getItemDims(it)
    const col = Math.max(0, Math.min(GRID_COLS - w, Number(it.col || 0)))
    const row = Math.max(0, Number(it.row || 0))
    const box = { col, row, w, h }

    let overlapsAny = rectsOverlap(aBox, box)
    if (!overlapsAny) {
      for (let rr = row; rr < row + h && !overlapsAny; rr++) {
        for (let cc = col; cc < col + w; cc++) {
          if (occupied.has(`${cc},${rr}`)) {
            overlapsAny = true
            break
          }
        }
      }
    }

    if (!overlapsAny) {
      markOccupied(occupied, col, row, w, h)
      placedMap.set(k, { col, row })
    } else {
      colliding.push(it)
    }
  }

  // Push colliding items cleanly below the anchor (or nearest available slot)
  for (const it of colliding) {
    const k = entryKey(it)
    const { w, h } = getItemDims(it)
    const spot = findFreeSpot(occupied, w, h, aRow + anchorDims.h, 14)
    markOccupied(occupied, spot.col, spot.row, w, h)
    placedMap.set(k, spot)
  }

  return allItems.map((it) => {
    if (Number(it.page || 0) !== page) return it
    const pos = placedMap.get(entryKey(it))
    return pos ? { ...it, col: pos.col, row: pos.row } : it
  })
}

/**
 * Reconcile unified mobile_layout (apps + folders + widgets with explicit page, col, row).
 */
function reconcileLayout(savedLayout, legacyWidgets, plugins) {
  const validIds = new Set(plugins.map((p) => p.id))
  const seenApps = new Set()
  const seenWidgets = new Set()
  const raw = []

  if (Array.isArray(savedLayout)) {
    for (const entry of savedLayout) {
      if (!entry || typeof entry !== 'object') continue
      const page = Number(entry.page || 0)
      const hasPos = typeof entry.col === 'number' && typeof entry.row === 'number'
      if (entry.type === 'widget' && entry.id && !seenWidgets.has(entry.id)) {
        seenWidgets.add(entry.id)
        raw.push({
          type: 'widget',
          id: entry.id,
          widgetType: entry.widgetType || entry.kind || 'sys-clock',
          app_id: entry.app_id || '',
          size: entry.size || '1x4',
          page,
          ...(hasPos ? { col: entry.col, row: entry.row } : {}),
        })
      } else if (entry.type === 'app' && validIds.has(entry.id) && !seenApps.has(entry.id)) {
        seenApps.add(entry.id)
        raw.push({
          type: 'app',
          id: entry.id,
          page,
          ...(hasPos ? { col: entry.col, row: entry.row } : {}),
        })
      } else if (entry.type === 'folder' && Array.isArray(entry.items)) {
        const items = entry.items.filter((id) => validIds.has(id) && !seenApps.has(id))
        items.forEach((id) => seenApps.add(id))
        if (items.length >= 2) {
          raw.push({
            type: 'folder',
            id: entry.id || `folder_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
            name: entry.name || '实用工具',
            items,
            page,
            ...(hasPos ? { col: entry.col, row: entry.row } : {}),
          })
        } else if (items.length === 1) {
          raw.push({
            type: 'app',
            id: items[0],
            page,
            ...(hasPos ? { col: entry.col, row: entry.row } : {}),
          })
        }
      }
    }
  }

  if (Array.isArray(legacyWidgets)) {
    for (const w of legacyWidgets) {
      if (!w || !w.id || seenWidgets.has(w.id)) continue
      seenWidgets.add(w.id)
      raw.push({
        type: 'widget',
        id: w.id,
        widgetType: w.widgetType || w.type || 'sys-clock',
        app_id: w.app_id || '',
        size: w.size || (w.type === 'app-music' ? '2x4' : '1x4'),
        page: Number(w.page || 0),
        ...(typeof w.col === 'number' && typeof w.row === 'number' ? { col: w.col, row: w.row } : {}),
      })
    }
  }

  for (const p of plugins) {
    if (!seenApps.has(p.id)) {
      seenApps.add(p.id)
      raw.push({ type: 'app', id: p.id, page: 0 })
    }
  }

  // Assign valid non-overlapping (col, row) per page while preserving explicit coordinates!
  const occupiedByPage = new Map()
  const getOcc = (pg) => {
    if (!occupiedByPage.has(pg)) occupiedByPage.set(pg, new Set())
    return occupiedByPage.get(pg)
  }

  const placed = []
  // First pass: place items that already have valid explicit (col, row)
  const needSpot = []
  for (const it of raw) {
    const pg = Number(it.page || 0)
    const { w, h } = getItemDims(it)
    if (typeof it.col === 'number' && typeof it.row === 'number') {
      const col = Math.max(0, Math.min(GRID_COLS - w, Math.floor(it.col)))
      const row = Math.max(0, Math.floor(it.row))
      const occ = getOcc(pg)
      let free = true
      for (let r = row; r < row + h && free; r++) {
        for (let c = col; c < col + w; c++) {
          if (occ.has(`${c},${r}`)) {
            free = false
            break
          }
        }
      }
      if (free) {
        markOccupied(occ, col, row, w, h)
        placed.push({ ...it, page: pg, col, row })
        continue
      }
    }
    needSpot.push(it)
  }

  // Second pass: auto-place items without coordinates into first free spot on their page
  for (const it of needSpot) {
    const pg = Number(it.page || 0)
    const { w, h } = getItemDims(it)
    const occ = getOcc(pg)
    const spot = findFreeSpot(occ, w, h, 0, 14)
    markOccupied(occ, spot.col, spot.row, w, h)
    placed.push({ ...it, page: pg, col: spot.col, row: spot.row })
  }

  return placed
}

export default function MobileDesktopGrid({
  plugins,
  savedLayout,
  legacyWidgets = [],
  onSaveLayout,
  onOpenPlugin,
  onStartPlugin,
  busyIds,
  hasWallpaper,
  pageCount = 2,
  onAddPage,
  onRemoveLastPage,
  onOpenWidgetPicker,
  activePage = 0,
  onActivePageChange,
  updatedAppIds = [],
  iconSize = 54,
  onIconSizeChange,
}) {
  const safeIconSize = Math.max(42, Math.min(72, Number(iconSize) || 54))
  const folderBoxSize = Math.max(38, safeIconSize - 4)
  const miniIconSize = Math.max(14, Math.round(folderBoxSize * 0.36))
  const pluginMap = useMemo(() => {
    const m = {}
    for (const p of plugins) m[p.id] = p
    return m
  }, [plugins])

  const [items, setItems] = useState(() => reconcileLayout(savedLayout, legacyWidgets, plugins))
  const [editMode, setEditMode] = useState(false)
  const [openFolderId, setOpenFolderId] = useState(null)
  // { key, page, x, y, offsetX, offsetY, width, height, mergeTargetKey }
  const [dragState, setDragState] = useState(null)

  const pagerRef = useRef(null)
  const gridRefs = useRef(new Map()) // pageIdx -> grid HTMLElement
  const longPressTimer = useRef(null)
  const pointerStart = useRef(null)
  const didDrag = useRef(false)
  const itemsRef = useRef(items)
  itemsRef.current = items

  const slotNodesRef = useRef(new Map()) // key -> HTMLElement
  const prevRectsRef = useRef(null)
  const lastMoveCellRef = useRef('')
  const dragChangedRef = useRef(false)
  const dragStartItemsRef = useRef(null)
  const edgeFlipTimerRef = useRef(null)
  const edgeDirRef = useRef(null) // 'left' | 'right' | null
  const dragPageRef = useRef(0)
  const dragActiveRef = useRef(false)
  const lastPointerRef = useRef({ x: 0, y: 0 })
  const [edgeHint, setEdgeHint] = useState(null) // 'left' | 'right' | null

  useEffect(() => {
    if (dragState) return
    setItems(reconcileLayout(savedLayout, legacyWidgets, plugins))
  }, [savedLayout, legacyWidgets, plugins, dragState])

  const snapshotRects = () => {
    const map = new Map()
    slotNodesRef.current.forEach((node, key) => {
      if (node) map.set(key, node.getBoundingClientRect())
    })
    prevRectsRef.current = map
  }

  // Smooth 60fps FLIP spring animation whenever any item shifts cells!
  useLayoutEffect(() => {
    const prev = prevRectsRef.current
    if (!prev) return
    prevRectsRef.current = null

    const draggedKey = dragState?.key
    slotNodesRef.current.forEach((node, key) => {
      if (!node || key === draggedKey) return
      const oldRect = prev.get(key)
      if (!oldRect) return
      const newRect = node.getBoundingClientRect()
      const dx = oldRect.left - newRect.left
      const dy = oldRect.top - newRect.top
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) return

      node.style.transition = 'none'
      node.style.transform = `translate3d(${dx}px, ${dy}px, 0)`
      void node.getBoundingClientRect()
      node.style.transition = 'transform 260ms cubic-bezier(0.22, 1, 0.36, 1)'
      node.style.transform = 'translate3d(0, 0, 0)'
    })
  }, [items, dragState?.key])

  const totalPages = useMemo(() => {
    const maxItemPage = items.reduce((mx, it) => Math.max(mx, Number(it.page || 0)), 0)
    return Math.max(2, Number(pageCount || 2), maxItemPage + 1)
  }, [items, pageCount])

  const commitLayout = (next) => {
    const cleaned = reconcileLayout(next, [], plugins)
    setItems(cleaned)
    onSaveLayout(cleaned)
  }

  const scrollToPage = (pageIdx) => {
    const el = pagerRef.current
    if (!el) return
    el.scrollTo({ left: pageIdx * el.clientWidth, behavior: 'smooth' })
    onActivePageChange?.(pageIdx)
  }

  const handlePagerScroll = () => {
    const el = pagerRef.current
    if (!el || !el.clientWidth) return
    const next = Math.round(el.scrollLeft / el.clientWidth)
    if (next !== activePage && next >= 0 && next < totalPages) {
      onActivePageChange?.(next)
    }
  }

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current)
      longPressTimer.current = null
    }
  }

  const clearEdgeFlip = () => {
    if (edgeFlipTimerRef.current) {
      clearTimeout(edgeFlipTimerRef.current)
      edgeFlipTimerRef.current = null
    }
    edgeDirRef.current = null
    setEdgeHint(null)
  }

  // Lock native touch scrolling immediately the moment a long-press drag activates
  // so the held icon follows the finger right away without needing a second tap!
  useEffect(() => {
    const onTouchMove = (e) => {
      if (dragActiveRef.current) {
        e.preventDefault()
      } else if (longPressTimer.current && e.touches?.[0]) {
        const t = e.touches[0]
        lastPointerRef.current = { x: t.clientX, y: t.clientY }
        if (pointerStart.current) {
          const dist = Math.hypot(t.clientX - pointerStart.current.x, t.clientY - pointerStart.current.y)
          if (dist > 14) clearLongPress()
        }
      }
    }
    window.addEventListener('touchmove', onTouchMove, { passive: false })
    return () => window.removeEventListener('touchmove', onTouchMove)
  }, [])

  const startDragForEntry = (entry, clientX, clientY) => {
    const key = entryKey(entry)
    const node = slotNodesRef.current.get(key)
    const rect = node ? node.getBoundingClientRect() : { left: clientX - 32, top: clientY - 32, width: 64, height: 64 }
    dragActiveRef.current = true
    dragChangedRef.current = false
    dragStartItemsRef.current = itemsRef.current.map((it) =>
      it.type === 'folder' ? { ...it, items: [...it.items] } : { ...it }
    )
    dragPageRef.current = Number(entry.page || 0)
    lastMoveCellRef.current = `${dragPageRef.current}:${entry.col},${entry.row}`
    setDragState({
      key,
      page: dragPageRef.current,
      x: clientX,
      y: clientY,
      offsetX: clientX - rect.left,
      offsetY: clientY - rect.top,
      width: rect.width,
      height: rect.height,
      mergeTargetKey: null,
    })
  }

  const handlePointerDown = (e, entry) => {
    if (e.button && e.button !== 0) return
    const key = entryKey(entry)
    didDrag.current = false
    const x = e.clientX
    const y = e.clientY
    pointerStart.current = { key, x, y }
    lastPointerRef.current = { x, y }

    if (editMode) {
      startDragForEntry(entry, x, y)
      return
    }

    clearLongPress()
    longPressTimer.current = setTimeout(() => {
      setEditMode(true)
      didDrag.current = true
      if (navigator.vibrate) {
        try { navigator.vibrate(18) } catch {}
      }
      startDragForEntry(entry, lastPointerRef.current.x, lastPointerRef.current.y)
    }, 360)
  }

  useEffect(() => {
    if (!dragState) return

    const onMove = (e) => {
      const x = e.clientX
      const y = e.clientY
      if (pointerStart.current) {
        const dist = Math.hypot(x - pointerStart.current.x, y - pointerStart.current.y)
        if (dist > 6) didDrag.current = true
      }

      const curItems = itemsRef.current
      const draggedIdx = curItems.findIndex((it) => entryKey(it) === dragState.key)
      if (draggedIdx === -1) return
      const draggedItem = curItems[draggedIdx]
      const page = dragPageRef.current
      const { w, h } = getItemDims(draggedItem)

      // 0) Edge-hold cross-page flip (wider 52px edge zone for effortless one-hand cross-page drag)
      const EDGE_ZONE = 52
      const winW = window.innerWidth
      let wantDir = null
      if (x < EDGE_ZONE && page > 0) wantDir = 'left'
      else if (x > winW - EDGE_ZONE && page < totalPages - 1) wantDir = 'right'

      if (wantDir !== edgeDirRef.current) {
        clearEdgeFlip()
        if (wantDir) {
          edgeDirRef.current = wantDir
          setEdgeHint(wantDir)
          edgeFlipTimerRef.current = setTimeout(() => {
            const curP = dragPageRef.current
            const nextP = wantDir === 'right' ? Math.min(totalPages - 1, curP + 1) : Math.max(0, curP - 1)
            if (nextP !== curP) {
              dragPageRef.current = nextP
              if (navigator.vibrate) {
                try { navigator.vibrate(15) } catch {}
              }
              scrollToPage(nextP)
              snapshotRects()
              // Move dragged item onto nextP in the base snapshot so old page restores cleanly!
              const base = (dragStartItemsRef.current || itemsRef.current).map((it) =>
                entryKey(it) === dragState.key
                  ? { ...it, page: nextP, col: 0, row: 0 }
                  : (it.type === 'folder' ? { ...it, items: [...it.items] } : { ...it })
              )
              dragStartItemsRef.current = base
              const resolved = resolvePageCollisions(base, nextP, dragState.key)
              dragChangedRef.current = true
              lastMoveCellRef.current = `${nextP}:0,0`
              setItems(resolved)
              setDragState((prev) => (prev ? { ...prev, page: nextP, mergeTargetKey: null } : null))
            }
            clearEdgeFlip()
          }, 420)
        }
      }

      // 1) Check if single app is hovering dead-center of another app/folder on current page -> folder merge
      let nextMergeKey = null
      if (draggedItem.type === 'app' && !wantDir) {
        const els = document.elementsFromPoint(x, y)
        for (const el of els) {
          const slotEl = el.closest?.('[data-desktop-key]')
          if (slotEl) {
            const k = slotEl.getAttribute('data-desktop-key')
            if (k && k !== dragState.key) {
              const targetItem = curItems.find((it) => entryKey(it) === k && Number(it.page || 0) === page)
              if (targetItem && (targetItem.type === 'app' || targetItem.type === 'folder')) {
                const rect = slotEl.getBoundingClientRect()
                const cx = rect.left + rect.width / 2
                const cy = rect.top + rect.height / 2
                if (Math.hypot(x - cx, y - cy) < rect.width * 0.28) {
                  nextMergeKey = k
                }
              }
            }
            break
          }
        }
      }

      // 2) Compute exact 2D (col, row) directly from current page's grid container geometry!
      if (!nextMergeKey && !wantDir) {
        const gridEl = gridRefs.current.get(page)
        if (gridEl) {
          const gRect = gridEl.getBoundingClientRect()
          const cellW = (gRect.width - (GRID_COLS - 1) * GAP_X) / GRID_COLS
          const stepX = cellW + GAP_X
          const stepY = ROW_HEIGHT + GAP_Y

          const ghostLeft = x - dragState.offsetX
          const ghostTop = y - dragState.offsetY

          const targetCol = w >= GRID_COLS
            ? 0
            : Math.max(0, Math.min(GRID_COLS - w, Math.round((ghostLeft - gRect.left) / stepX)))
          const targetRow = Math.max(0, Math.min(DEFAULT_ROWS - h, Math.round((ghostTop - gRect.top) / stepY)))

          const cellSig = `${page}:${targetCol},${targetRow}`
          if (cellSig !== lastMoveCellRef.current) {
            lastMoveCellRef.current = cellSig
            snapshotRects()
            const base = dragStartItemsRef.current || curItems
            const moved = base.map((it) =>
              entryKey(it) === dragState.key ? { ...it, page, col: targetCol, row: targetRow } : { ...it }
            )
            const resolved = resolvePageCollisions(moved, page, dragState.key)
            dragChangedRef.current = true
            setItems(resolved)
          }
        }
      }

      setDragState((prev) =>
        prev ? { ...prev, x, y, mergeTargetKey: nextMergeKey } : null
      )
    }

    const onUp = () => {
      clearLongPress()
      clearEdgeFlip()
      dragActiveRef.current = false
      setDragState((cur) => {
        if (!cur) return null
        const curItems = itemsRef.current
        const draggedIdx = curItems.findIndex((it) => entryKey(it) === cur.key)

        if (cur.mergeTargetKey && draggedIdx !== -1) {
          const targetIdx = curItems.findIndex((it) => entryKey(it) === cur.mergeTargetKey)
          if (targetIdx !== -1 && targetIdx !== draggedIdx) {
            snapshotRects()
            const next = curItems.map((it) => (it.type === 'folder' ? { ...it, items: [...it.items] } : { ...it }))
            const dragged = next[draggedIdx]
            const target = next[targetIdx]
            if (dragged.type === 'app' && target.type === 'folder') {
              target.items.push(dragged.id)
              next.splice(draggedIdx, 1)
              commitLayout(next)
            } else if (dragged.type === 'app' && target.type === 'app') {
              const folder = {
                type: 'folder',
                id: `folder_${Date.now()}`,
                name: '实用工具',
                items: [target.id, dragged.id],
                page: Number(target.page || 0),
                col: target.col,
                row: target.row,
              }
              next[targetIdx] = folder
              next.splice(draggedIdx, 1)
              commitLayout(next)
            }
            return null
          }
        }

        if (dragChangedRef.current) {
          commitLayout(curItems)
        }
        dragStartItemsRef.current = null
        return null
      })
    }

    window.addEventListener('pointermove', onMove, { passive: true })
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      clearEdgeFlip()
      dragActiveRef.current = false
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [dragState?.key, totalPages])

  const openFolder = items.find((it) => it.type === 'folder' && it.id === openFolderId) || null

  const renameFolder = (folderId, newName) => {
    const next = items.map((it) => (it.type === 'folder' && it.id === folderId ? { ...it, name: newName } : it))
    commitLayout(next)
  }

  const removeAppFromFolder = (folderId, appId) => {
    snapshotRects()
    const next = []
    for (const it of items) {
      if (it.type === 'folder' && it.id === folderId) {
        const remain = it.items.filter((id) => id !== appId)
        if (remain.length >= 2) {
          next.push({ ...it, items: remain })
        } else if (remain.length === 1) {
          next.push({ type: 'app', id: remain[0], page: Number(it.page || 0), col: it.col, row: it.row })
        }
        next.push({ type: 'app', id: appId, page: Number(it.page || 0) })
      } else {
        next.push(it)
      }
    }
    commitLayout(next)
    if (!next.some((x) => x.type === 'folder' && x.id === folderId)) {
      setOpenFolderId(null)
    }
  }

  const handleRemoveWidget = (widgetId) => {
    snapshotRects()
    commitLayout(items.filter((it) => !(it.type === 'widget' && it.id === widgetId)))
  }

  // Anchor-preserving resize: keep exact top-left (col, row) and only push overlapping items!
  const handleResizeWidget = (widgetId, nextSize) => {
    snapshotRects()
    const spec = WIDGET_SIZES.find((s) => s.id === nextSize) || WIDGET_SIZES[1]
    let targetPage = 0
    const updated = items.map((it) => {
      if (it.type === 'widget' && it.id === widgetId) {
        targetPage = Number(it.page || 0)
        const nextCol = Math.max(0, Math.min(GRID_COLS - spec.cols, Number(it.col || 0)))
        const nextRow = Math.max(0, Math.min(DEFAULT_ROWS - spec.rows, Number(it.row || 0)))
        return { ...it, size: nextSize, col: nextCol, row: nextRow }
      }
      return it
    })
    const resolved = resolvePageCollisions(updated, targetPage, `widget:${widgetId}`)
    commitLayout(resolved)
  }

  const handleMoveItemPage = (itemId, itemType, targetPage) => {
    snapshotRects()
    const updated = items.map((it) => {
      if (it.type === itemType && it.id === itemId) {
        const copy = { ...it, page: targetPage }
        delete copy.col
        delete copy.row
        return copy
      }
      return it
    })
    commitLayout(updated)
  }

  const labelStyle = {
    color: hasWallpaper ? '#FFFFFF' : 'var(--ink)',
    textShadow: hasWallpaper ? '0 1px 4px rgba(0,0,0,0.82)' : 'none',
  }

  const draggedEntry = dragState ? items.find((it) => entryKey(it) === dragState.key) : null

  return (
    <div className="md:hidden select-none pb-14">
      <div>
        {/* Floating Edit mode banner with Global Icon Size Slider (sits cleanly above Row 1!) */}
        {editMode && (
          <div
            className="fixed left-3 right-3 z-30 px-3 py-1.5 rounded-2xl ui-glass-bar border shadow-md space-y-1.5 text-[11px]"
            style={{ top: 'max(6px, calc(env(safe-area-inset-top, 0px) - 10px))' }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="truncate" style={{ color: 'var(--ink)' }}>拖动自由定位 · 贴左右边缘可跨屏</span>
              <button
                onClick={() => setEditMode(false)}
                className="px-2.5 py-0.5 rounded-full font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer"
                style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
              >
                <Check size={12} /> 完成
              </button>
            </div>
            {onIconSizeChange && (
              <div className="flex items-center gap-2 pt-0.5">
                <span className="shrink-0 text-[10px]" style={{ color: 'var(--ink-secondary)' }}>图标大小</span>
                <input
                  type="range"
                  min={42}
                  max={72}
                  step={1}
                  value={safeIconSize}
                  onPointerDown={(e) => e.stopPropagation()}
                  onTouchStart={(e) => e.stopPropagation()}
                  onChange={(e) => onIconSizeChange(Number(e.target.value))}
                  className="flex-1 h-1.5 accent-indigo-500 cursor-pointer"
                />
                <span className="font-mono text-[10px] w-8 text-right shrink-0" style={{ color: 'var(--accent)' }}>
                  {safeIconSize}px
                </span>
              </div>
            )}
          </div>
        )}

        {/* Wider, Clearer Glowing Edge-Flip Zones while dragging near screen edges */}
        {edgeHint === 'left' && (
          <div className="fixed left-0 top-14 bottom-24 w-12 z-40 pointer-events-none rounded-r-3xl bg-gradient-to-r from-indigo-500/75 via-indigo-400/35 to-transparent flex items-center justify-start pl-2.5 text-white text-xl font-bold shadow-lg">
            ‹
          </div>
        )}
        {edgeHint === 'right' && (
          <div className="fixed right-0 top-14 bottom-24 w-12 z-40 pointer-events-none rounded-l-3xl bg-gradient-to-l from-indigo-500/75 via-indigo-400/35 to-transparent flex items-center justify-end pr-2.5 text-white text-xl font-bold shadow-lg">
            ›
          </div>
        )}

        {/* Multi-Page Swipeable 4×7 Explicit-Coordinate Home Screen (swipe works in edit mode too; only locked during active drag!) */}
        <div
          ref={pagerRef}
          onScroll={handlePagerScroll}
          className={`flex no-scrollbar ${dragState ? 'overflow-x-hidden' : 'overflow-x-auto snap-x snap-mandatory'}`}
          style={{ WebkitOverflowScrolling: 'touch' }}
        >
          {Array.from({ length: totalPages }).map((_, pageIdx) => {
            const pageEntries = items.filter((entry) => Number(entry.page || 0) === pageIdx)
            const isEmptyPage = pageEntries.length === 0
            const maxRowUsed = pageEntries.reduce((mx, e) => {
              const { h } = getItemDims(e)
              return Math.max(mx, Number(e.row || 0) + h)
            }, DEFAULT_ROWS)
            const rowCount = Math.max(DEFAULT_ROWS, maxRowUsed)

            return (
              <div key={pageIdx} className="w-full shrink-0 snap-center px-1 min-h-[calc(100dvh-190px)]">
                {!isEmptyPage || dragState ? (
                  <div
                    ref={(el) => {
                      if (el) gridRefs.current.set(pageIdx, el)
                      else gridRefs.current.delete(pageIdx)
                    }}
                    className="grid relative px-0.5 pt-1"
                    style={{
                      gridTemplateColumns: `repeat(${GRID_COLS}, minmax(0, 1fr))`,
                      gridTemplateRows: `repeat(${rowCount}, ${ROW_HEIGHT}px)`,
                      columnGap: `${GAP_X}px`,
                      rowGap: `${GAP_Y}px`,
                      touchAction: dragState ? 'none' : 'pan-x pan-y',
                    }}
                  >
                    {pageEntries.map((entry) => {
                      const k = entryKey(entry)
                      const { w, h } = getItemDims(entry)
                      const col = Number(entry.col || 0)
                      const row = Number(entry.row || 0)
                      const isBeingDragged = dragState?.key === k
                      const isMergeTarget = dragState?.mergeTargetKey === k

                      const gridPlacement = {
                        gridColumn: `${col + 1} / span ${w}`,
                        gridRow: `${row + 1} / span ${h}`,
                        touchAction: editMode ? 'none' : 'auto',
                        WebkitTouchCallout: 'none',
                        WebkitUserSelect: 'none',
                      }

                      const bindRef = (el) => {
                        if (el) slotNodesRef.current.set(k, el)
                        else slotNodesRef.current.delete(k)
                      }

                      // 1) Widget slot
                      if (entry.type === 'widget') {
                        return (
                          <div
                            key={k}
                            ref={bindRef}
                            data-desktop-key={k}
                            onPointerDown={(e) => handlePointerDown(e, entry)}
                            onPointerUp={clearLongPress}
                            onPointerCancel={clearLongPress}
                            onContextMenu={(e) => e.preventDefault()}
                            style={gridPlacement}
                            className={`z-10 will-change-transform ${
                              editMode && !isBeingDragged ? 'animate-wiggle cursor-grab' : ''
                            }`}
                          >
                            {isBeingDragged ? (
                              <div
                                className="w-full h-full rounded-[20px] transition-all"
                                style={{
                                  backgroundColor: hasWallpaper ? 'rgba(255,255,255,0.12)' : 'rgba(99,102,241,0.08)',
                                }}
                              />
                            ) : (
                              <DesktopWidgetCard
                                widget={entry}
                                plugins={plugins}
                                editMode={editMode}
                                totalPages={totalPages}
                                hasWallpaper={hasWallpaper}
                                onRemove={handleRemoveWidget}
                                onResize={handleResizeWidget}
                                onMovePage={(id, nextP) => handleMoveItemPage(id, 'widget', nextP)}
                                onOpenPlugin={onOpenPlugin}
                                onStartPlugin={onStartPlugin}
                              />
                            )}
                          </div>
                        )
                      }

                      // 2) Folder slot
                      if (entry.type === 'folder') {
                        const folderPlugins = entry.items.map((id) => pluginMap[id]).filter(Boolean)
                        return (
                          <div
                            key={k}
                            ref={bindRef}
                            data-desktop-key={k}
                            onPointerDown={(e) => handlePointerDown(e, entry)}
                            onPointerUp={clearLongPress}
                            onPointerCancel={clearLongPress}
                            onContextMenu={(e) => e.preventDefault()}
                            style={gridPlacement}
                            onClick={() => {
                              if (didDrag.current) return
                              setOpenFolderId(entry.id)
                            }}
                            className={`z-10 flex flex-col items-center justify-center gap-1 cursor-pointer will-change-transform ${
                              editMode && !isBeingDragged ? 'animate-wiggle' : ''
                            }`}
                          >
                            {isBeingDragged ? (
                              <div
                                className="w-[52px] h-[52px] rounded-[22%]"
                                style={{ backgroundColor: hasWallpaper ? 'rgba(255,255,255,0.12)' : 'rgba(99,102,241,0.08)' }}
                              />
                            ) : (
                              <>
                                <div
                                  className="flex items-center justify-center"
                                  style={{ width: safeIconSize, height: safeIconSize }}
                                >
                                  <div
                                    style={{ width: folderBoxSize, height: folderBoxSize }}
                                    className={`ios-folder-bubble rounded-[22%] p-1 grid grid-cols-2 gap-0.5 place-items-center transition-transform duration-200 ${
                                      isMergeTarget ? 'scale-115 ring-2 ring-indigo-400' : ''
                                    }`}
                                  >
                                    {folderPlugins.slice(0, 4).map((fp) => (
                                      <ToolIcon
                                        key={fp.id}
                                        pluginId={fp.id}
                                        name={fp.icon}
                                        color={fp.accent_color}
                                        size={miniIconSize}
                                        offline={!fp.status?.running}
                                        frameless={true}
                                        iconVer={fp.icon_ver || ''}
                                      />
                                    ))}
                                  </div>
                                </div>
                                <span className="text-[11px] font-semibold truncate w-full text-center leading-tight" style={labelStyle}>
                                  {entry.name}
                                </span>
                              </>
                            )}
                          </div>
                        )
                      }

                      // 3) App Icon slot
                      const p = pluginMap[entry.id]
                      if (!p) return null
                      const running = p.status?.running
                      const busy = !!busyIds[p.id]

                      return (
                        <div
                          key={k}
                          ref={bindRef}
                          data-desktop-key={k}
                          onPointerDown={(e) => handlePointerDown(e, entry)}
                          onPointerUp={clearLongPress}
                          onPointerCancel={clearLongPress}
                          onContextMenu={(e) => e.preventDefault()}
                          style={gridPlacement}
                          onClick={() => {
                            if (didDrag.current || editMode || busy) return
                            onOpenPlugin(p)
                          }}
                          className={`z-10 flex flex-col items-center justify-center gap-1 cursor-pointer will-change-transform ${
                            editMode && !isBeingDragged ? 'animate-wiggle' : ''
                          }`}
                        >
                          {isBeingDragged ? (
                            <div
                              className="rounded-[22%] border-2 border-dashed"
                              style={{
                                width: safeIconSize,
                                height: safeIconSize,
                                borderColor: 'rgba(99,102,241,0.8)',
                                backgroundColor: 'rgba(99,102,241,0.16)',
                              }}
                            />
                          ) : (
                            <>
                              <div
                                style={{ width: safeIconSize, height: safeIconSize }}
                                className={`rounded-[22%] flex items-center justify-center transition-transform duration-200 ${
                                  isMergeTarget ? 'scale-115 ios-folder-bubble ring-2 ring-indigo-400' : ''
                                }`}
                              >
                                <ToolIcon
                                  pluginId={p.id}
                                  name={p.icon}
                                  color={p.accent_color}
                                  size={safeIconSize}
                                  offline={!running}
                                  frameless={true}
                                  iconVer={p.icon_ver || ''}
                                />
                              </div>
                              <span className="text-[11px] font-semibold w-full text-center leading-tight flex items-center justify-center gap-1 px-0.5" style={labelStyle}>
                                {updatedAppIds.includes(p.id) && (
                                  <span
                                    className="inline-block w-[7px] h-[7px] rounded-full shrink-0"
                                    style={{ backgroundColor: '#007AFF', boxShadow: '0 0 0 1px rgba(255,255,255,0.65)' }}
                                  />
                                )}
                                <span className="truncate">{busy ? '启动中...' : (p.short_name || p.name)}</span>
                              </span>
                            </>
                          )}
                        </div>
                      )
                    })}
                  </div>
                ) : (
                  <div className="px-2 pt-8">
                    <div
                      className="rounded-3xl p-6 text-center space-y-3 border border-dashed"
                      style={{
                        backgroundColor: hasWallpaper ? 'rgba(24,27,36,0.45)' : 'var(--surface-subtle)',
                        borderColor: hasWallpaper ? 'rgba(255,255,255,0.28)' : 'var(--border-strong)',
                        color: hasWallpaper ? '#fff' : 'var(--ink-secondary)',
                        backdropFilter: hasWallpaper ? 'blur(14px)' : undefined,
                      }}
                    >
                      <div className="text-xs font-medium">第 {pageIdx + 1} 屏 · 专属小组件与扩展桌面</div>
                      <div className="flex items-center justify-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => onOpenWidgetPicker?.(pageIdx)}
                          className="px-3.5 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                          style={{ backgroundColor: 'var(--accent)', color: '#fff' }}
                        >
                          <Plus size={14} /> 添加小组件到这一屏
                        </button>
                        {pageIdx === totalPages - 1 && totalPages > 2 && (
                          <button
                            type="button"
                            onClick={() => {
                              onRemoveLastPage?.()
                              scrollToPage(Math.max(0, pageIdx - 1))
                            }}
                            className="px-3 py-2 rounded-xl text-xs font-medium cursor-pointer"
                            style={{ backgroundColor: 'rgba(220,38,38,0.16)', color: hasWallpaper ? '#FCA5A5' : 'var(--danger)' }}
                          >
                            删除此空屏
                          </button>
                        )}
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Bottom iOS Page Indicator Dots + Quick Controls (fixed cleanly ~12px above bottom tab bar) */}
      <div
        className="fixed left-0 right-0 z-20 flex items-center justify-center gap-2.5 pointer-events-none"
        style={{ bottom: 'calc(68px + env(safe-area-inset-bottom, 0px))' }}
      >
        <button
          type="button"
          onClick={() => onOpenWidgetPicker?.(activePage)}
          className="pointer-events-auto px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ui-glass-bar border shadow-sm"
          style={{ color: 'var(--ink)' }}
        >
          <Plus size={12} /> 小组件
        </button>

        <div className="pointer-events-auto inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-full ui-glass-bar border shadow-sm">
          {Array.from({ length: totalPages }).map((_, idx) => (
            <button
              key={idx}
              type="button"
              onClick={() => scrollToPage(idx)}
              aria-label={`第 ${idx + 1} 屏`}
              className="h-1.5 rounded-full transition-all cursor-pointer border-0 p-0"
              style={{
                width: activePage === idx ? 16 : 6,
                backgroundColor: activePage === idx ? 'var(--accent)' : 'var(--ink-muted)',
                opacity: activePage === idx ? 1 : 0.45,
              }}
            />
          ))}
          {totalPages < 8 && (
            <button
              type="button"
              onClick={() => {
                const nextIdx = totalPages
                onAddPage?.()
                setTimeout(() => scrollToPage(nextIdx), 60)
              }}
              title="新增一屏桌面"
              className="ml-0.5 w-4 h-4 rounded-full inline-flex items-center justify-center cursor-pointer border-0 p-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent)' }}
            >
              <Plus size={11} />
            </button>
          )}
        </div>

        <button
          type="button"
          onClick={() => setEditMode((v) => !v)}
          className="pointer-events-auto px-2.5 py-1 rounded-full text-[11px] font-medium inline-flex items-center gap-1 cursor-pointer ui-glass-bar border shadow-sm"
          style={{ color: editMode ? 'var(--accent)' : 'var(--ink)' }}
        >
          <SlidersHorizontal size={11} /> {editMode ? '完成' : '整理'}
        </button>
      </div>

      {/* True-to-Life Lifted iOS Drag Preview */}
      {dragState && draggedEntry && (
        <div
          className="fixed pointer-events-none z-50"
          style={{
            left: dragState.x - dragState.offsetX,
            top: dragState.y - dragState.offsetY,
            width: dragState.width,
            height: dragState.height,
            transform: 'scale(1.05)',
            filter: 'drop-shadow(0 18px 28px rgba(0,0,0,0.38))',
            opacity: 0.94,
          }}
        >
          {draggedEntry.type === 'app' && pluginMap[draggedEntry.id] ? (
            <div className="w-full h-full flex flex-col items-center justify-center gap-1">
              <ToolIcon
                pluginId={draggedEntry.id}
                name={pluginMap[draggedEntry.id].icon}
                color={pluginMap[draggedEntry.id].accent_color}
                size={safeIconSize + 4}
                offline={!pluginMap[draggedEntry.id].status?.running}
                frameless={true}
                iconVer={pluginMap[draggedEntry.id].icon_ver || ''}
              />
              <span className="text-[11px] font-semibold truncate w-full text-center" style={labelStyle}>
                {pluginMap[draggedEntry.id].short_name || pluginMap[draggedEntry.id].name}
              </span>
            </div>
          ) : draggedEntry.type === 'widget' ? (
            <DesktopWidgetCard
              widget={draggedEntry}
              plugins={plugins}
              editMode={false}
              totalPages={totalPages}
              hasWallpaper={hasWallpaper}
              onRemove={() => {}}
              onOpenPlugin={() => {}}
              onStartPlugin={() => {}}
            />
          ) : (
            <div className="w-full h-full flex items-center justify-center">
              <div className="ios-folder-bubble w-14 h-14 rounded-[22%]" />
            </div>
          )}
        </div>
      )}

      {/* iOS-Style Expanded Folder Overlay */}
      {openFolder && (
        <div
          className="fixed inset-0 z-50 flex flex-col items-center justify-center p-6 bg-black/45 backdrop-blur-md"
          onClick={() => setOpenFolderId(null)}
        >
          <div className="w-full max-w-xs space-y-4" onClick={(e) => e.stopPropagation()}>
            <input
              value={openFolder.name}
              onChange={(e) => renameFolder(openFolder.id, e.target.value)}
              className="w-full text-center text-lg font-bold bg-transparent text-white outline-none border-b border-transparent focus:border-white/50 pb-1"
              style={{ textShadow: '0 1px 6px rgba(0,0,0,0.6)' }}
            />
            <div className="ios-folder-bubble rounded-3xl p-5 grid grid-cols-3 gap-4">
              {openFolder.items.map((appId) => {
                const p = pluginMap[appId]
                if (!p) return null
                return (
                  <div key={p.id} className="relative flex flex-col items-center gap-1.5">
                    {editMode && (
                      <button
                        onClick={() => removeAppFromFolder(openFolder.id, p.id)}
                        className="absolute -top-1.5 -left-1 z-10 w-5 h-5 rounded-full bg-slate-900/85 text-white flex items-center justify-center text-[10px] border border-white/30"
                        title="移出文件夹"
                      >
                        <X size={11} />
                      </button>
                    )}
                    <button
                      onClick={() => {
                        if (editMode) return
                        setOpenFolderId(null)
                        onOpenPlugin(p)
                      }}
                      className="flex flex-col items-center gap-1.5 bg-transparent border-0 p-0 cursor-pointer"
                    >
                      <ToolIcon
                        pluginId={p.id}
                        name={p.icon}
                        color={p.accent_color}
                        size={54}
                        offline={!p.status?.running}
                        frameless={true}
                        iconVer={p.icon_ver || ''}
                      />
                      <span
                        className="text-[11px] font-semibold truncate w-16 text-center text-white"
                        style={{ textShadow: '0 1px 4px rgba(0,0,0,0.8)' }}
                      >
                        {p.short_name || p.name}
                      </span>
                    </button>
                  </div>
                )
              })}
            </div>
            <div className="text-center">
              <button
                onClick={() => setEditMode((v) => !v)}
                className="px-3.5 py-1.5 rounded-full text-xs font-medium bg-white/20 text-white backdrop-blur-md border border-white/25"
              >
                {editMode ? '完成整理' : '移出图标 / 整理'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
