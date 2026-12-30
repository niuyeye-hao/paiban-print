import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'

const DONE_KEY = 'paiban.onboarding.v1'

const STEPS = [
  {
    key: 'data',
    target: '[data-tour="data-card"]',
    kicker: '新手村 · 关卡 1',
    title: '数据已自动就绪',
    desc: '这里显示当前多维表格的数据表与字段数量，排版时会自动带入每条记录的数据。',
    tip: '无需手动导入，切换表格数据会自动同步。',
  },
  {
    key: 'templates',
    target: '[data-tour="templates"]',
    kicker: '新手村 · 关卡 2',
    title: '挑选你的版式',
    desc: '点击「切换模板」，在场景模板与企业模板中挑选合适的版式。使用模板不会自动保存，点击「保存模板」才会加入我的模板。',
    tip: '企业模板由管理员审核后全员共享。',
  },
  {
    key: 'drawer',
    target: '[data-tour="drawer"]',
    kicker: '新手村 · 关卡 3',
    title: '召唤数据与组件',
    desc: '点击「数据组件」打开左侧面板，可以把字段、表格、二维码、印章等模块拖进版式。',
    tip: '中、大窗口下左侧面板会常驻显示。',
  },
  {
    key: 'edit',
    target: '[data-tour="edit"]',
    kicker: '新手村 · 关卡 4',
    title: '进入设计台',
    desc: '点击「编辑模板」进入设计模式，自由调整元素位置、字体、纸张方向与页边距。',
    tip: '右侧属性面板可精细调整选中元素。',
  },
  {
    key: 'zoom',
    target: '[data-tour="zoom"]',
    kicker: '新手村 · 关卡 5',
    title: '预览与一键适应',
    desc: '预览区实时显示排版效果。点击「适应」，页面会自动缩放到当前容器宽度，完整显示不裁切。',
    tip: '双击预览页也可以快速放大 / 缩小。',
  },
  {
    key: 'print',
    target: '[data-tour="print"]',
    kicker: '最终关 · 交付',
    title: '打印与导出',
    desc: '确认无误后点击「打印」，也可以下载 PDF、导出压缩包或导出模板 JSON 备份。',
    tip: '批量打印前请先选择「当前行 / 选中行 / 整个视图」。',
  },
]

function readDone() {
  try {
    return localStorage.getItem(DONE_KEY) === 'done'
  } catch (e) {
    return false
  }
}

function writeDone() {
  try {
    localStorage.setItem(DONE_KEY, 'done')
  } catch (e) {
    // ignore
  }
}

export default function OnboardingTour({ open, onClose }) {
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState(null)

  useEffect(() => {
    if (open) setIndex(0)
  }, [open])

  const step = STEPS[index]

  // 跟随目标元素位置实时更新聚光灯（滚动、窗口缩放都能对齐）
  useEffect(() => {
    if (!open) return undefined
    const el = document.querySelector(step.target)
    if (el) {
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches
      el.scrollIntoView({ block: 'center', inline: 'nearest', behavior: reduced ? 'auto' : 'smooth' })
    }
    let raf = 0
    const tick = () => {
      const node = document.querySelector(step.target)
      if (node) {
        const r = node.getBoundingClientRect()
        const next = { top: r.top, left: r.left, width: r.width, height: r.height }
        setRect((prev) => {
          if (!prev) return next
          const same =
            Math.abs(prev.top - next.top) < 1 &&
            Math.abs(prev.left - next.left) < 1 &&
            Math.abs(prev.width - next.width) < 1 &&
            Math.abs(prev.height - next.height) < 1
          return same ? prev : next
        })
      } else {
        setRect((prev) => (prev === null ? prev : null))
      }
      raf = requestAnimationFrame(tick)
    }
    raf = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(raf)
  }, [open, step.target, index])

  const finish = useCallback(() => {
    writeDone()
    onClose?.()
  }, [onClose])

  const next = useCallback(() => {
    setIndex((i) => {
      if (i >= STEPS.length - 1) {
        finish()
        return i
      }
      return i + 1
    })
  }, [finish])

  const prev = useCallback(() => {
    setIndex((i) => Math.max(0, i - 1))
  }, [])

  useEffect(() => {
    if (!open) return undefined
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault()
        finish()
      } else if (e.key === 'ArrowRight' || e.key === 'Enter') {
        e.preventDefault()
        next()
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault()
        prev()
      }
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [open, finish, next, prev])

  const layout = useMemo(() => {
    if (typeof window === 'undefined') {
      return { panelW: 330, panelH: 230, spot: null, placement: 'center', top: 100, left: 100, arrowLeft: 165 }
    }
    const vw = window.innerWidth
    const vh = window.innerHeight
    const panelW = Math.min(330, vw - 24)
    const panelH = 236
    const pad = 6
    const spot = rect
      ? {
          top: rect.top - pad,
          left: rect.left - pad,
          width: rect.width + pad * 2,
          height: rect.height + pad * 2,
        }
      : null
    if (!spot) {
      return {
        panelW,
        panelH,
        spot: null,
        placement: 'center',
        top: Math.max(12, (vh - panelH) / 2),
        left: Math.max(12, (vw - panelW) / 2),
        arrowLeft: panelW / 2,
      }
    }
    const cx = spot.left + spot.width / 2
    const cy = spot.top + spot.height / 2
    const belowTop = spot.top + spot.height + 16
    const aboveTop = spot.top - 16 - panelH
    let placement = 'bottom'
    let top = belowTop
    if (belowTop + panelH > vh - 12) {
      if (aboveTop >= 12) {
        placement = 'top'
        top = aboveTop
      } else {
        placement = 'center'
        top = Math.max(12, Math.min(vh - panelH - 12, cy - panelH / 2))
      }
    }
    const left = Math.max(12, Math.min(vw - panelW - 12, cx - panelW / 2))
    const arrowLeft = Math.max(20, Math.min(panelW - 20, cx - left))
    return { panelW, panelH, spot, placement, top, left, arrowLeft }
  }, [rect])

  if (!open) return null

  const isLast = index === STEPS.length - 1

  return (
    <div className="tour-root" role="dialog" aria-modal="false" aria-label="新手指引">
      {layout.spot ? (
        <div
          className="tour-spot"
          style={{
            top: layout.spot.top,
            left: layout.spot.left,
            width: layout.spot.width,
            height: layout.spot.height,
          }}
        >
          <span className="tour-pulse" />
          <span className="tour-corner tl" />
          <span className="tour-corner tr" />
          <span className="tour-corner bl" />
          <span className="tour-corner br" />
        </div>
      ) : (
        <div className="tour-dim" />
      )}

      <div
        className={`tour-panel is-${layout.placement}`}
        style={{
          top: layout.top,
          left: layout.left,
          width: layout.panelW,
          '--tour-arrow-left': `${layout.arrowLeft}px`,
        }}
      >
        <div className="tour-head">
          <span className="tour-mascot">
            <Icon name="sparkle" size={15} />
          </span>
          <div className="tour-head-text">
            <span className="tour-kicker">{step.kicker}</span>
            <span className="tour-count">
              {index + 1} / {STEPS.length}
            </span>
          </div>
          <button type="button" className="tour-skip" onClick={finish}>
            跳过引导
          </button>
        </div>

        <div className="tour-progress" aria-hidden="true">
          {STEPS.map((s, i) => (
            <span
              key={s.key}
              className={`tour-seg ${i < index ? 'done' : ''} ${i === index ? 'active' : ''}`}
            />
          ))}
        </div>

        <h3 className="tour-title">{step.title}</h3>
        <p className="tour-desc">{step.desc}</p>
        {step.tip && (
          <div className="tour-tip">
            <Icon name="sparkle" size={11} />
            <span>{step.tip}</span>
          </div>
        )}

        <div className="tour-foot">
          <button type="button" className="tour-btn ghost" onClick={prev} disabled={index === 0}>
            上一步
          </button>
          {isLast ? (
            <button type="button" className="tour-btn primary gold" onClick={finish}>
              <Icon name="check" size={13} />
              开始使用
            </button>
          ) : (
            <button type="button" className="tour-btn primary" onClick={next}>
              下一步
              <Icon name="right" size={13} />
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

export { STEPS as TOUR_STEPS, readDone as hasSeenOnboarding }
