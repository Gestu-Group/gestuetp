import { useEffect, useState } from 'react'
import { supabase } from '../../../../lib/supabase'

interface HistoryEntry { id: string; year: number; frameworkName: string; score: number | null; findingsCount: number | null }
interface HistoryRow { id: string; year: number; framework_name: string | null; score: number | null; findings_count: number | null }

/** Audits précédents de l'organisation. */
export function AuditHistory(): JSX.Element {
  const [history, setHistory] = useState<HistoryEntry[]>([])

  useEffect(() => {
    const ac = new AbortController()
    void (async (): Promise<void> => {
      const { data, error } = await supabase.from('audit_history').select('id, year, framework_name, score, findings_count')
        .order('year', { ascending: false }).abortSignal(ac.signal).returns<HistoryRow[]>()
      if (ac.signal.aborted) return
      if (error) { console.error('AuditHistory:', error.message); return }
      setHistory(data.map((h) => ({ id: h.id, year: h.year, frameworkName: h.framework_name ?? '', score: h.score, findingsCount: h.findings_count })))
    })()
    return () => ac.abort()
  }, [])

  return (
    <section>
      <p className="text-sm font-bold mb-3">Évolution dans le temps</p>
      {history.length > 0 ? (
        <>
          {/* Score bars */}
          <div className="bg-white border border-gray-200 rounded-xl p-5 mb-4">
            <div className="flex items-end gap-5 h-32 px-4 border-b border-gray-100">
              {history.slice().reverse().map((h) => {
                const pct = h.score ?? 0
                const color = pct >= 80 ? 'bg-green-500' : pct >= 60 ? 'bg-forest-500' : pct >= 40 ? 'bg-gold-500' : 'bg-red-400'
                return (
                  <div key={h.id} className="flex-1 flex flex-col items-center gap-1">
                    <span className={`text-[11px] font-bold ${pct >= 60 ? 'text-forest-700' : pct >= 40 ? 'text-[#7A5C10]' : 'text-red-700'}`}>
                      {h.score !== null ? `${h.score}%` : '?'}
                    </span>
                    <div className={`w-full ${color} rounded-t-md`} style={{ height: `${Math.max(pct * 1.1, 8)}px`, opacity: 0.8 }} />
                  </div>
                )
              })}
            </div>
            <div className="flex gap-5 px-4 pt-2">
              {history.slice().reverse().map((h) => (
                <span key={h.id} className="flex-1 text-center text-xs text-gray-600">{h.year}</span>
              ))}
            </div>
          </div>

          {/* Table */}
          <div className="bg-white border border-gray-200 rounded-xl overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b-2 border-gray-100 bg-gray-50/50">
                  <th className="text-left px-3 py-2.5 text-xs font-semibold uppercase text-gray-600">Année</th>
                  <th className="text-left px-3 py-2.5 text-xs font-semibold uppercase text-gray-600">Référentiel</th>
                  <th className="text-center px-3 py-2.5 text-xs font-semibold uppercase text-gray-600">Score</th>
                  <th className="text-center px-3 py-2.5 text-xs font-semibold uppercase text-gray-600">Constats</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id} className="border-b border-gray-50">
                    <td className="px-3 py-2.5 font-semibold">{h.year}</td>
                    <td className="px-3 py-2.5">{h.frameworkName}</td>
                    <td className="px-3 py-2.5 text-center">
                      {h.score !== null ? (
                        <span className={`font-bold ${h.score >= 80 ? 'text-green-600' : h.score >= 60 ? 'text-forest-700' : h.score >= 40 ? 'text-[#7A5C10]' : 'text-red-700'}`}>{h.score}%</span>
                      ) : <span className="text-gray-600">-</span>}
                    </td>
                    <td className="px-3 py-2.5 text-center text-gray-700">{h.findingsCount ?? '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      ) : (
        <div className="bg-white border border-gray-200 rounded-xl p-5 text-center">
          <p className="text-xs text-gray-600">L&rsquo;historique des audits précédents apparaîtra ici.</p>
        </div>
      )}
    </section>
  )
}
