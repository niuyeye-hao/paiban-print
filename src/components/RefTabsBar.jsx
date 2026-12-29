import React from 'react'
import Icon from './Icon'
import { APP_NAME } from '../lib/appInfo'

export default function RefTabsBar({ title, onDetail, onHistory, onAddPlugin }) {
  return (
    <header className="ref-tabs-bar">
      <div className="rtb-left">
        <Icon name="table" size={15} className="rtb-doc-icon" />
        <span className="rtb-record" title={title || ''}>
          {title || APP_NAME}
        </span>
        <nav className="rtb-tabs">
          <button type="button" onClick={onDetail}>
            详情
          </button>
          <button type="button" onClick={onHistory}>
            历史
          </button>
          <button type="button" className="active">
            {APP_NAME}
          </button>
        </nav>
      </div>
      <div className="rtb-right">
        <button type="button" className="rtb-add-plugin" onClick={onAddPlugin}>
          <Icon name="plus" size={14} />
          添加插件
        </button>
      </div>
    </header>
  )
}
