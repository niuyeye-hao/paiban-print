import React, { useEffect, useState } from 'react'
import PrintRoot, { getRenderPages } from './PrintSheet'

export default function RenderPage({ jobId }) {
  const [job, setJob] = useState(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let cancelled = false
    fetch(`/api/render-jobs/${encodeURIComponent(jobId)}`)
      .then((r) => r.json())
      .then((data) => {
        if (cancelled) return
        if (!data?.ok || !data.job) setError(data?.error || '渲染任务不存在')
        else setJob(data.job)
      })
      .catch((e) => {
        if (!cancelled) setError(e?.message || '加载渲染任务失败')
      })
    return () => {
      cancelled = true
    }
  }, [jobId])

  useEffect(() => {
    if (!job) return undefined
    let cancelled = false
    window.__PAIBAN_RENDER_READY__ = false
    const run = async () => {
      try {
        if (document.fonts?.ready) await document.fonts.ready
      } catch (e) {
        // ignore
      }
      const imgs = Array.from(document.images || [])
      await Promise.all(
        imgs.map((img) =>
          img.complete
            ? Promise.resolve()
            : new Promise((resolve) => {
                img.onload = resolve
                img.onerror = resolve
              }),
        ),
      )
      await new Promise((r) => setTimeout(r, 150))
      if (!cancelled) window.__PAIBAN_RENDER_READY__ = true
    }
    run()
    return () => {
      cancelled = true
    }
  }, [job])

  if (error) return <div style={{ padding: 24 }}>{error}</div>
  if (!job) return <div style={{ padding: 24 }}>loading…</div>
  const pages = getRenderPages(job.template, job.records, job.records, '')
  return <PrintRoot template={job.template} pages={pages} />
}
