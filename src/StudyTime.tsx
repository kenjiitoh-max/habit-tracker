import { useState } from 'react'
import type { FormEvent } from 'react'
import { studyServices } from './lib/studyTime'
import type { createStudyTimeRepository, StudyDays } from './lib/studyTime'

interface Props {
  date: string
  repository: ReturnType<typeof createStudyTimeRepository>
  onChange?: () => void
}

type StudyService = keyof typeof studyServices

function MinutesForm({ service, minutes, save }: {
  service: StudyService
  minutes?: number
  save: (minutes: number) => void
}) {
  const [saved, setSaved] = useState(minutes !== undefined)
  const [error, setError] = useState(false)
  const label = studyServices[service]

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const input = event.currentTarget.elements.namedItem('minutes')
    if (!(input instanceof HTMLInputElement) || !input.validity.valid) return
    try {
      save(input.valueAsNumber)
      setSaved(true)
      setError(false)
    } catch {
      setError(true)
    }
  }

  return (
    <form className="study-time-form" onSubmit={submit}>
      <label htmlFor={`study-${service}`}>{label}（分）</label>
      <input id={`study-${service}`} name="minutes" type="number" min="0" step="any" required
        inputMode="decimal" placeholder="—" defaultValue={minutes}
        onChange={() => { setSaved(false); setError(false) }} />
      <button className="primary" aria-label={`${label}を保存`}>保存</button>
      <p className="study-time-status" role="status">{saved && '保存済み'}</p>
      {error && <p className="study-time-status error" role="alert">保存できませんでした。もう一度お試しください。</p>}
    </form>
  )
}

const recorded = (value: number | undefined): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0

function previousDay(days: StudyDays, date: string) {
  const services = (Object.keys(studyServices) as StudyService[]).filter((service) => !recorded(days[date]?.[service]))
  return Object.entries(days).filter(([day]) => day < date).sort(([a], [b]) => b.localeCompare(a))
    .map(([day, minutes]) => ({ day, minutes: services.flatMap((service) => recorded(minutes?.[service]) ? [[service, minutes[service]] as const] : []) }))
    .find((item) => item.minutes.length)
}

export default function StudyTime({ date, repository, onChange }: Props) {
  const [versions, setVersions] = useState<Partial<Record<StudyService, number>>>({})
  const [repeatError, setRepeatError] = useState(false)
  let minutes: ReturnType<typeof repository.getMinutes> | null
  let previous: ReturnType<typeof previousDay> = undefined
  try {
    minutes = repository.getMinutes(date)
    previous = previousDay(repository.listDays(), date)
  } catch { minutes = null }

  function repeatPrevious() {
    const saved: StudyService[] = []
    try {
      const latest = previousDay(repository.listDays(), date)
      for (const [service, value] of latest?.minutes ?? []) {
        repository.saveMinutes(date, service, value)
        saved.push(service)
      }
      setRepeatError(false)
    } catch { setRepeatError(true) }
    setVersions((items) => ({ ...items, ...Object.fromEntries(saved.map((service) => [service, (items[service] ?? 0) + 1])) }))
    onChange?.()
  }

  return (
    <section className="study-time" aria-labelledby="study-time-heading">
      <div className="section-heading"><h2 id="study-time-heading">今日の英語学習</h2></div>
      <div className="habit-card">
        {minutes ? <>
          {previous && <div className="previous-set">
            <p className="field-note">前回（{previous.day}）：{previous.minutes.map(([service, value]) => `${studyServices[service]} ${value}分`).join('・')}</p>
            <button type="button" className="primary add-set-button" onClick={repeatPrevious}>前回と同じ</button>
            {repeatError && <p className="study-time-status error" role="alert">保存できませんでした。もう一度お試しください。</p>}
          </div>}
          {(Object.keys(studyServices) as StudyService[]).map((service) => (
            <MinutesForm key={`${service}-${versions[service] ?? 0}`} service={service} minutes={minutes[service]}
              save={(value) => { repository.saveMinutes(date, service, value); onChange?.() }} />
          ))}
        </> : <p className="error" role="alert">学習時間を読み込めませんでした。再読み込みしてください。</p>}
      </div>
    </section>
  )
}
