const COLORS = {
  blue: '#3370ff',
  green: '#12b76a',
  amber: '#f79009',
  grid: '#eef1f5',
  axis: '#d0d5dd',
  label: '#8a919f',
  text: '#1f2329',
}

function dayLabel(date) {
  const s = String(date || '')
  return s.length >= 10 ? s.slice(5) : s
}

function niceTop(value) {
  const max = Math.max(1, Number(value) || 0)
  if (max <= 4) return 4
  if (max <= 10) return Math.ceil(max / 2) * 2
  if (max <= 30) return Math.ceil(max / 5) * 5
  return Math.ceil(max / 10) * 10
}

function WeekBars({ week }) {
  const W = 600
  const H = 190
  const L = 36
  const R = 12
  const T = 24
  const B = 30
  const plotW = W - L - R
  const plotH = H - T - B
  const top = niceTop(Math.max(0, ...week.map((d) => Number(d.activeUsers) || 0)))
  const slot = plotW / Math.max(1, week.length)
  const barW = Math.min(36, slot * 0.42)
  const ticks = [0, top / 2, top]

  return (
    <svg className="ac-chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="近7天每日使用人数柱状图">
      {ticks.map((t) => {
        const y = T + plotH - (t / top) * plotH
        return (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y} y2={y} stroke={COLORS.grid} strokeWidth="1" />
            <text x={L - 7} y={y + 3.5} textAnchor="end" fontSize="11" fill={COLORS.label}>
              {Math.round(t)}
            </text>
          </g>
        )
      })}
      <line x1={L} x2={W - R} y1={T + plotH} y2={T + plotH} stroke={COLORS.axis} strokeWidth="1" />
      {week.map((d, i) => {
        const v = Number(d.activeUsers) || 0
        const h = (v / top) * plotH
        const cx = L + slot * i + slot / 2
        const y = T + plotH - h
        return (
          <g key={d.date || i}>
            <rect
              x={cx - barW / 2}
              y={y}
              width={barW}
              height={Math.max(h, v > 0 ? 2 : 0)}
              rx="4"
              fill={COLORS.blue}
            >
              <title>{`${d.date} 使用人数：${v}`}</title>
            </rect>
            <text x={cx} y={y - 6} textAnchor="middle" fontSize="11.5" fontWeight="600" fill={v ? COLORS.text : COLORS.label}>
              {v}
            </text>
            <text x={cx} y={H - 9} textAnchor="middle" fontSize="11" fill={COLORS.label}>
              {dayLabel(d.date)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

const ACTIVITY_SERIES = [
  { key: 'opens', label: '打开', color: COLORS.blue },
  { key: 'prints', label: '打印', color: COLORS.green },
  { key: 'pdfs', label: '导出', color: COLORS.amber },
]

function ActivityBars({ week }) {
  const W = 600
  const H = 205
  const L = 36
  const R = 12
  const T = 22
  const B = 30
  const plotW = W - L - R
  const plotH = H - T - B
  const allValues = week.flatMap((d) => ACTIVITY_SERIES.map((s) => Number(d[s.key]) || 0))
  const top = niceTop(Math.max(0, ...allValues))
  const slot = plotW / Math.max(1, week.length)
  const groupW = slot * 0.62
  const barW = Math.max(7, Math.min(13, (groupW - 4) / ACTIVITY_SERIES.length - 2))
  const gap = 2
  const ticks = [0, top / 2, top]

  return (
    <svg className="ac-chart-svg" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="近7天打开、打印、导出次数分组柱状图">
      {ticks.map((t) => {
        const y = T + plotH - (t / top) * plotH
        return (
          <g key={t}>
            <line x1={L} x2={W - R} y1={y} y2={y} stroke={COLORS.grid} strokeWidth="1" />
            <text x={L - 7} y={y + 3.5} textAnchor="end" fontSize="11" fill={COLORS.label}>
              {Math.round(t)}
            </text>
          </g>
        )
      })}
      <line x1={L} x2={W - R} y1={T + plotH} y2={T + plotH} stroke={COLORS.axis} strokeWidth="1" />
      {week.map((d, i) => {
        const groupCenter = L + slot * i + slot / 2
        const startX =
          groupCenter - (ACTIVITY_SERIES.length * barW + (ACTIVITY_SERIES.length - 1) * gap) / 2
        return (
          <g key={d.date || i}>
            {ACTIVITY_SERIES.map((s, si) => {
              const v = Number(d[s.key]) || 0
              const h = (v / top) * plotH
              const x = startX + si * (barW + gap)
              return (
                <rect
                  key={s.key}
                  x={x}
                  y={T + plotH - h}
                  width={barW}
                  height={Math.max(h, v > 0 ? 2 : 0)}
                  rx="2.5"
                  fill={s.color}
                >
                  <title>{`${d.date} ${s.label}：${v} 次`}</title>
                </rect>
              )
            })}
            <text x={groupCenter} y={H - 9} textAnchor="middle" fontSize="11" fill={COLORS.label}>
              {dayLabel(d.date)}
            </text>
          </g>
        )
      })}
    </svg>
  )
}

function TemplateStatusBar({ approved, pending }) {
  const total = (Number(approved) || 0) + (Number(pending) || 0)
  if (!total) {
    return <div className="ac-chart-empty">暂无企业模板数据</div>
  }
  const approvedPct = ((Number(approved) || 0) / total) * 100
  const pendingPct = 100 - approvedPct
  return (
    <div className="ac-template-status">
      <div className="ac-template-bar" role="img" aria-label={`企业模板状态：已发布 ${approved}，待审核 ${pending}`}>
        {approved > 0 && (
          <div className="ac-template-seg approved" style={{ width: `${approvedPct}%` }}>
            <span>已发布 {approved}</span>
          </div>
        )}
        {pending > 0 && (
          <div className="ac-template-seg pending" style={{ width: `${pendingPct}%` }}>
            <span>待审核 {pending}</span>
          </div>
        )}
      </div>
      <div className="ac-template-legend">
        <span>
          <i style={{ background: COLORS.green }} />
          已发布 {approved}
        </span>
        <span>
          <i style={{ background: COLORS.amber }} />
          待审核 {pending}
        </span>
      </div>
    </div>
  )
}

export default function StatsCharts({ stats }) {
  if (!stats) return null
  const week = Array.isArray(stats.week) ? stats.week : []
  const hasUsage = week.some(
    (d) => Number(d.activeUsers) || Number(d.opens) || Number(d.prints) || Number(d.pdfs),
  )
  const totalWeekOpens = week.reduce((sum, d) => sum + (Number(d.opens) || 0), 0)
  const totalWeekPrints = week.reduce((sum, d) => sum + (Number(d.prints) || 0), 0)
  const totalWeekPdfs = week.reduce((sum, d) => sum + (Number(d.pdfs) || 0), 0)

  return (
    <div className="ac-charts">
      <div className="ac-chart-card">
        <div className="ac-chart-head">
          <div>
            <div className="ac-chart-title">近 7 天每日使用人数</div>
            <div className="ac-chart-note">按用户标识去重，1 人当天多次使用只计 1 人</div>
          </div>
          <div className="ac-chart-badge">单位：人</div>
        </div>
        {hasUsage ? <WeekBars week={week} /> : <div className="ac-chart-empty">暂无使用数据，更新后会自动累计</div>}
      </div>

      <div className="ac-chart-card">
        <div className="ac-chart-head">
          <div>
            <div className="ac-chart-title">近 7 天打开 / 打印 / 导出次数</div>
            <div className="ac-chart-note">
              近 7 天合计：打开 {totalWeekOpens} 次 · 打印 {totalWeekPrints} 次 · 导出 {totalWeekPdfs} 次
            </div>
          </div>
          <div className="ac-chart-legend">
            {ACTIVITY_SERIES.map((s) => (
              <span key={s.key}>
                <i style={{ background: s.color }} />
                {s.label}
              </span>
            ))}
          </div>
        </div>
        {hasUsage ? (
          <ActivityBars week={week} />
        ) : (
          <div className="ac-chart-empty">暂无使用数据，更新后会自动累计</div>
        )}
      </div>

      <div className="ac-chart-card">
        <div className="ac-chart-head">
          <div>
            <div className="ac-chart-title">企业模板审核分布</div>
            <div className="ac-chart-note">审核通过后全员可见，待审核模板仅管理员可见</div>
          </div>
        </div>
        <TemplateStatusBar approved={stats.approvedCount} pending={stats.pendingCount} />
      </div>
    </div>
  )
}
