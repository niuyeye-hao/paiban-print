import React from 'react'
import Icon from './Icon'

const FONT_SIZES = [7, 8, 9, 10, 11, 12, 14, 16, 18, 20, 24, 28, 36]

export default function EditorBar({
  template,
  selectedEl,
  onChangeElement,
  onRenameTemplate,
  onExit,
  canUndo,
  canRedo,
  onUndo,
  onRedo,
  pageLabel,
  onModifyPage,
  onSaveTemplate,
  onToast,
}) {
  const locked = !!template?.locked
  const st = selectedEl?.style || {}

  const apply = (patch) => {
    if (locked) {
      onToast?.('模板已锁定，解锁后可编辑')
      return
    }
    if (!selectedEl) {
      onToast?.('请先选中画布中的元素，再设置样式')
      return
    }
    onChangeElement({ ...selectedEl, style: { ...(selectedEl.style || {}), ...patch } })
  }

  const clearContent = () => {
    if (locked) {
      onToast?.('模板已锁定，解锁后可编辑')
      return
    }
    if (!selectedEl) {
      onToast?.('请先选中要清空的元素')
      return
    }
    if (selectedEl.type === 'text') {
      onChangeElement({ ...selectedEl, text: '' })
      onToast?.('已清空文本内容')
    } else {
      onToast?.('仅支持清空文本元素的文字内容')
    }
  }

  return (
    <header className="editor-bar">
      <button type="button" className="eb-exit" onClick={onExit} title="退出编辑">
        <Icon name="close" size={14} />
        退出
      </button>
      <span className="eb-divider" />
      <input
        className="eb-title"
        value={template?.name || ''}
        disabled={locked}
        onChange={(e) => onRenameTemplate?.(e.target.value)}
        title={locked ? '模板已锁定' : '修改模板名称'}
      />
      <span className="eb-divider" />
      <select
        className="eb-select"
        value={st.fontSize || 9}
        disabled={locked}
        title="字号"
        onChange={(e) => apply({ fontSize: Number(e.target.value) || 9 })}
      >
        {FONT_SIZES.map((n) => (
          <option key={n} value={n}>
            {n}
          </option>
        ))}
      </select>
      <button
        type="button"
        className={`eb-btn eb-strong ${st.bold ? 'active' : ''}`}
        title="加粗"
        onClick={() => apply({ bold: !st.bold })}
      >
        <Icon name="bold" size={15} />
      </button>
      <button
        type="button"
        className={`eb-btn ${st.italic ? 'active' : ''}`}
        title="斜体"
        onClick={() => apply({ italic: !st.italic })}
      >
        <Icon name="italic" size={15} />
      </button>
      <button
        type="button"
        className={`eb-btn ${st.underline ? 'active' : ''}`}
        title="下划线"
        onClick={() => apply({ underline: !st.underline })}
      >
        <Icon name="underline" size={15} />
      </button>
      <button
        type="button"
        className="eb-btn eb-h"
        title="一级标题（18pt 加粗）"
        onClick={() => apply({ fontSize: 18, bold: true })}
      >
        H1
      </button>
      <button
        type="button"
        className="eb-btn eb-h"
        title="二级标题（14pt 加粗）"
        onClick={() => apply({ fontSize: 14, bold: true })}
      >
        H2
      </button>
      <span className="eb-divider" />
      <button
        type="button"
        className={`eb-btn ${st.align === 'left' || !st.align ? 'active' : ''}`}
        title="左对齐"
        onClick={() => apply({ align: 'left' })}
      >
        <Icon name="alignLeft" size={15} />
      </button>
      <button
        type="button"
        className={`eb-btn ${st.align === 'center' ? 'active' : ''}`}
        title="居中对齐"
        onClick={() => apply({ align: 'center' })}
      >
        <Icon name="alignCenter" size={15} />
      </button>
      <button
        type="button"
        className={`eb-btn ${st.align === 'right' ? 'active' : ''}`}
        title="右对齐"
        onClick={() => apply({ align: 'right' })}
      >
        <Icon name="alignRight" size={15} />
      </button>
      <label className="eb-color" title="字体颜色">
        <span>A</span>
        <input
          type="color"
          value={/^#[0-9a-fA-F]{6}$/.test(st.color || '') ? st.color : '#1f2329'}
          disabled={locked}
          onChange={(e) => apply({ color: e.target.value })}
        />
      </label>
      <button type="button" className="eb-btn eb-clear" title="清空选中文本内容" onClick={clearContent}>
        <Icon name="trash" size={14} />
        清空
      </button>
      <span className="eb-divider" />
      <button type="button" className="eb-btn" disabled={!canUndo} onClick={onUndo} title="撤销">
        <Icon name="undo" size={15} />
      </button>
      <button type="button" className="eb-btn" disabled={!canRedo} onClick={onRedo} title="重做">
        <Icon name="redo" size={15} />
      </button>
      <div className="eb-right">
        {template?.draft && (
          <button type="button" className="eb-save" onClick={() => onSaveTemplate?.()}>
            <Icon name="check" size={13} />
            保存模板
          </button>
        )}
        {locked && (
          <span className="eb-locked">
            <Icon name="lock" size={12} />
            已锁定
          </span>
        )}
        <span className="eb-page-label">{pageLabel}</span>
        <button type="button" className="eb-modify" onClick={onModifyPage}>
          修改
        </button>
      </div>
    </header>
  )
}
