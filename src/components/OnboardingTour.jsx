import React, { useCallback, useEffect, useMemo, useState } from 'react'
import Icon from './Icon'

const DONE_KEY = 'paiban.onboarding.v2'

const STEPS = [
  {
    key: 'create',
    target: '[data-tour="wizard-types"]',
    label: '创建模板',
    title: '创建模板',
    desc: '这里选择模板类型：在线排版可拖拽组件，自动表格按当前表字段生成，视图模板把多条记录合成清单；也支持导入 JSON 模板或上传 PDF 自动转模板。',
    tip: '创建完成后，先在主界面点「保存模板」，再回到模板库发布共享。',
  },
  {
    key: 'upload',
    target: '[data-tour="tm-grid"] .tm-card .tm-menu-btn',
    label: '上传模板',
    title: '上传并共享模板',
    desc: '模板保存后，点击模板卡片右上角「···」→「发布到企业模板」，选择分类提交；管理员审核通过后，同企业成员即可在企业模板中使用。',
    tip: '也可在「创建排版」中选择「导入模板」上传已有 JSON 文件。',
  },
  {
    key: 'use',
    target: '[data-tour="tm-grid"] .tm-card .tm-use-btn',
    label: '使用模板',
    title: '使用模板',
    desc: '在模板库点击模板卡片或「使用」即可应用当前模板；应用后回到主界面预览效果，点「编辑模板」可继续微调。使用模板不会自动保存，点「保存模板」才加入我的模板。',
    tip: '发布到企业模板后，成员在「企业模板」分类中即可使用。',
  },
  {
    key: 'pdf',
    target: '[data-tour="download"]',
    label: '导出 PDF',
    title: '导出 PDF / 打印',
    desc: '确认预览无误后，点击「下载 PDF」按当前行、选中行或整个视图生成 PDF；需要打印可直接点「打印」，或在「更多格式」中导出图片压缩包与模板 JSON。',
    tip: '导出前先在下方选择打印范围。',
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

export default function OnboardingTour({ open, onClose, onStepChange }) {
  const [index, setIndex] = useState(0)
  const [rect, setRect] = useState(null)

  useEffect(() => {
    if (open) setIndex(0)
  }, [open])

  const step = STEPS[index]

  // 通知外层跳转到该步骤对应的页面（模板库 / 创建排版弹窗 / 主界面）
  useEffect(() => {
    if (!open) return
    onStepChange?.(step.key)
  }, [open, step.key, onStepChange])

  // 跟随目标元素位置实时更新高亮区域（滚动、窗口缩放都能对齐）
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
      return { panelW: 336, panelH: 220, spot: null, placement: 'center', top: 100, left: 100, arrowLeft: 168 }
    }
    const vw = window.innerWidth
    const vh = window.innerHeight
    const panelW = Math.min(336, vw - 24)
    const panelH = 228
    const pad = 5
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
    const belowTop = spot.top + spot.height + 14
    const aboveTop = spot.top - 14 - panelH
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
    <div className="tour-root" role="dialog" aria-modal="false" aria-label="功能指引">
      {layout.spot ? (
        <div
          className="tour-spot"
          style={{
            top: layout.spot.top,
            left: layout.spot.left,
            width: layout.spot.width,
            height: layout.spot.height,
          }}
        />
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
          <span className="tour-icon">
            <Icon name="help" size={14} />
          </span>
          <span className="tour-label">{step.label}</span>
          <span className="tour-count">
            {index + 1} / {STEPS.length}
          </span>
          <button type="button" className="tour-skip" onClick={finish}>
            跳过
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
            <span>{step.tip}</span>
          </div>
        )}

        <div className="tour-foot">
          <button type="button" className="tour-btn ghost" onClick={prev} disabled={index === 0}>
            上一步
          </button>
          {isLast ? (
            <button type="button" className="tour-btn primary" onClick={finish}>
              <Icon name="check" size={13} />
              完成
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
