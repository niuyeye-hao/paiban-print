import React from 'react'
import Icon from './Icon'
import { ELEMENT_LABELS } from '../lib/templates'

const ALIGNS = [
  ['left', 'alignLeft', '左对齐'],
  ['center', 'alignCenter', '居中'],
  ['right', 'alignRight', '右对齐'],
]

export default function DesignToolbar({ el, style, onChangeStyle, onDuplicate, onDelete, onOpenProps }) {
  if (!el) return null
  const st = el.style || {}
  const fontSize = Number(st.fontSize) || 12
  const setStyle = (patch) => onChangeStyle(patch)
  const setSize = (next) => setStyle({ fontSize: Math.max(6, Math.min(72, Math.round(next * 10) / 10)) })

  return (
    <div className="design-toolbar" style={style} onPointerDown={(e) => e.stopPropagation()}>
      <span className="dt-el-name">{ELEMENT_LABELS[el.type] || '元素'}</span>
      <span className="dt-sep" />
      <div className="dt-group" title="字体大小">
        <button type="button" className="dt-btn" onClick={() => setSize(fontSize - 1)} title="减小字号">
          A−
        </button>
        <span className="dt-size">{fontSize}</span>
        <button type="button" className="dt-btn" onClick={() => setSize(fontSize + 1)} title="增大字号">
          A+
        </button>
      </div>
      <span className="dt-sep" />
      <div className="dt-group">
        <button
          type="button"
          className={`dt-btn dt-icon ${st.bold ? 'active' : ''}`}
          onClick={() => setStyle({ bold: !st.bold })}
          title="加粗"
        >
          <Icon name="bold" size={14} />
        </button>
        <button
          type="button"
          className={`dt-btn dt-icon ${st.italic ? 'active' : ''}`}
          onClick={() => setStyle({ italic: !st.italic })}
          title="斜体"
        >
          <Icon name="italic" size={14} />
        </button>
        <button
          type="button"
          className={`dt-btn dt-icon ${st.underline ? 'active' : ''}`}
          onClick={() => setStyle({ underline: !st.underline })}
          title="下划线"
        >
          <Icon name="underline" size={14} />
        </button>
      </div>
      <span className="dt-sep" />
      <div className="dt-group">
        {ALIGNS.map(([val, icon, title]) => (
          <button
            key={val}
            type="button"
            className={`dt-btn dt-icon ${(st.align || 'left') === val ? 'active' : ''}`}
            onClick={() => setStyle({ align: val })}
            title={title}
          >
            <Icon name={icon} size={14} />
          </button>
        ))}
      </div>
      <span className="dt-sep" />
      <label className="dt-color" title="文字颜色">
        <span>颜色</span>
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(st.color || '') ? st.color : '#1f2329'}
          onChange={(e) => setStyle({ color: e.target.value })}
        />
      </label>
      <span className="dt-sep" />
      <div className="dt-group">
        {onOpenProps && (
          <button type="button" className="dt-btn" onClick={onOpenProps} title="边框 / 背景 / 位置等详细属性">
            边框
          </button>
        )}
        <button type="button" className="dt-btn dt-icon" onClick={onDuplicate} title="复制元素">
          <Icon name="copy" size={14} />
        </button>
        <button type="button" className="dt-btn dt-icon danger" onClick={onDelete} title="删除元素">
          <Icon name="trash" size={14} />
        </button>
      </div>
    </div>
  )
}
