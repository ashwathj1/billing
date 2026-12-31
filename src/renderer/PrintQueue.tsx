import React, { useState } from 'react'
import { Printer, RefreshCw } from 'lucide-react'
import { call, message, useLoad } from './ui'
import { en as t } from '../shared/en'
export function PrintQueue({ revision }: { revision?: number }) {
  const [jobs, reload] = useLoad(() => call('pendingPrints'), [revision])
  const [busy, setBusy] = useState<number>()
  const [status, setStatus] = useState('')
  if (!jobs?.length)
    return status ? (
      <p role="status" className="notice success">
        {status}
      </p>
    ) : null
  return (
    <details className="print-queue" open>
      <summary>
        <Printer size={18} /> {t.pendingPrints} <span className="badge">{jobs.length}</span>
      </summary>
      <p>{t.printHelp}</p>
      {jobs.map((job) => (
        <div className="row" key={job.id}>
          <b>{job.bill_no}</b>
          <button
            disabled={busy !== undefined}
            onClick={async () => {
              setBusy(job.id)
              setStatus('')
              try {
                const result = await call('retry', job.id)
                setStatus(result.failure || (result.pdf ? t.pdfSaved + result.pdf : t.allCopiesSent))
                reload()
              } catch (e) {
                setStatus(message(e))
              } finally {
                setBusy(undefined)
              }
            }}
          >
            <RefreshCw size={16} />
            {busy === job.id ? t.printing : t.retry}
          </button>
        </div>
      ))}
      {status && <p role="status">{status}</p>}
    </details>
  )
}
