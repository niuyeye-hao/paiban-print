import React, { useEffect, useRef, useState } from 'react'
import Icon from './Icon'
import { BRAND_LOGOS, getBrandLogo } from '../data/brand'

export default function LogoPicker({ value, onChange, variant = 'bar' }) {
  const [open, setOpen] = useState(false)
  const wrapRef = useRef(null)
  const current = getBrandLogo(value)

  useEffect(() => {
    if (!open) return undefined
    const onDown = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) setOpen(false)
    }
    const onKey = (e) => {
      if (e.key === 'Escape') setOpen(false)
    }
    document.addEventListener('pointerdown', onDown)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onDown)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  return (
    <div className={`logo-picker ${variant}`} ref={wrapRef}>
      <button
        type="button"
        className="logo-picker-btn"
        onClick={() => setOpen((v) => !v)}
        title={`切换公司 Logo（当前：${current.name}）`}
      >
        <img src={current.src} alt={current.name} />
        <Icon name="chevronDown" size={13} />
      </button>
      {open && (
        <div className="logo-picker-menu" role="menu">
          <div className="logo-picker-title">选择公司 Logo</div>
          {BRAND_LOGOS.map((logo) => (
            <button
              key={logo.key}
              type="button"
              className={`logo-option ${logo.key === current.key ? 'active' : ''}`}
              onClick={() => {
                onChange?.(logo.key)
                setOpen(false)
              }}
            >
              <span className="logo-option-img">
                <img src={logo.src} alt={logo.name} />
              </span>
              <span className="logo-option-text">
                <span className="logo-option-name">{logo.name}</span>
                <span className="logo-option-company">{logo.company}</span>
              </span>
              {logo.key === current.key && <Icon name="check" size={14} />}
            </button>
          ))}
          <div className="logo-picker-hint">切换后所有模板中的公司 Logo 会同步更新</div>
        </div>
      )}
    </div>
  )
}
