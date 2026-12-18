import { Button } from './Button'
import { ChoiceGroup } from './ChoiceGroup'
import { useLayoutEffect, useRef, useState } from 'react'
import type { RuntimeController } from '../runtime/RuntimeController'
import type { Quality, RuntimeSnapshot } from '../runtime/types'
import { usePreferences, type Preferences } from '../state/preferences'

const labels = {
  vi: {
    title: 'Tùy chọn', close: 'Đóng', scroll: 'Cuộn để xem thêm tùy chọn', language: 'Ngôn ngữ', theme: 'Giao diện',
    light: 'Giao diện sáng', dark: 'Giao diện tối',
    detail: 'Mức chi tiết', full: 'Đầy đủ', low: 'Nhẹ',
    current: 'Đang dùng: ', pending: 'Đang chuẩn bị: ',
    failed: 'Không đổi được mức chi tiết. Cảnh đang xem vẫn dùng được.',
    retry: 'Chọn lại mức vừa thử để tải lại.',
    returning: 'Chờ mở lại mẫu ban đầu trước khi đổi mức chi tiết.',
    loading: 'Có thể đổi mức chi tiết khi mẫu sẵn sàng.',
    unavailable: 'Thử lại cảnh trước khi đổi mức chi tiết.',
    movement: 'Giảm chuyển động', enable: 'Bật Giảm chuyển động', disable: 'Tắt Giảm chuyển động',
    system: 'Theo thiết bị', follows: 'Theo thiết bị.', custom: 'Theo lựa chọn của bạn.',
    active: 'Đang bật.', inactive: 'Đang tắt.', paused: 'Cảnh vẫn tạm dừng.',
  },
  en: {
    title: 'Settings', close: 'Close', scroll: 'Scroll for more settings', language: 'Language', theme: 'Appearance',
    light: 'Light theme', dark: 'Dark theme',
    detail: 'Detail level', full: 'Full detail', low: 'Low detail',
    current: 'In use: ', pending: 'Preparing: ',
    failed: 'The detail level couldn’t change. You can still use the current scene.',
    retry: 'Select that level again to retry.',
    returning: 'Wait for the original study to reopen before changing detail.',
    loading: 'You can change the detail level once the study is ready.',
    unavailable: 'Retry the scene before changing the detail level.',
    movement: 'Reduce motion', enable: 'Turn on reduced motion', disable: 'Turn off reduced motion',
    system: 'Use device setting', follows: 'Using your device setting.', custom: 'Using your choice.',
    active: 'Reduced motion is on.', inactive: 'Reduced motion is off.', paused: 'The study is still paused.',
  },
} as const

type Locale = Preferences['locale']
type OpenerProps = { locale: Locale; reading?: boolean; onOpen: (button: HTMLButtonElement) => void }

export function SettingsOpener({ locale, reading, onOpen }: OpenerProps) {
  return <Button className="openSettings" icon="settings" aria-haspopup="dialog" aria-controls="study-settings"
    data-action={reading ? 'open-reading-settings' : 'open-settings'}
    onClick={event => onOpen(event.currentTarget)}>
    {labels[locale].title}
  </Button>
}

function QualityNotice({ state, locale }: { state: RuntimeSnapshot; locale: Locale }) {
  const t = labels[locale]
  const kind = state.loadPhase !== 'ready' ? state.loadPhase : state.journey?.busy ? 'returning' :
    state.qualityError ? 'error' : state.pendingQuality ? 'pending' : 'ready'
  const note = state.loadPhase === 'error' ? t.unavailable : state.loadPhase !== 'ready' ? t.loading :
    state.journey?.busy ? t.returning :
    state.qualityError ? t.failed + ' ' + t.retry : state.pendingQuality ? t.pending + t[state.pendingQuality] + '.' : null
  return <p id="detail-activity" tabIndex={-1} data-testid="quality-status" data-state={kind} className="settingNote" role="status">
    {note && <>{note} </>}
    {state.loadPhase === 'ready' && <span>{t.current}{t[state.quality]}.</span>}
  </p>
}

type SettingsProps = {
  runtime: RuntimeController
  state: RuntimeSnapshot
  opener: HTMLButtonElement | null
  onClose: (panel: HTMLDialogElement) => void
}

// Reveal the focused hit area inside the dialog, never by scrolling the page.
// Opening from the detail suggestion can show both options, including the focus ring.
function revealSetting(body: HTMLElement, preferQualityPair = false) {
  const target = document.activeElement
  if (!(target instanceof HTMLElement) || !body.contains(target)) return
  const port = body.getBoundingClientRect()
  const pair = preferQualityPair && target.matches('input[name="quality"]')
    ? target.closest('.settingsPair')?.getBoundingClientRect() : undefined
  const outlineInset = 7 // 3px outline with a 4px offset.
  const item = pair && pair.height + 2 * outlineInset <= port.height
    ? pair : (target.closest('label') ?? target).getBoundingClientRect()
  const inset = Math.max(0, Math.min(12, (port.height - item.height) / 2))
  if (item.top < port.top + inset) body.scrollTop += item.top - port.top - inset
  else if (item.bottom > port.bottom - inset) body.scrollTop += item.bottom - port.bottom + inset
}

export function SettingsPanel({ runtime, state, opener, onClose }: SettingsProps) {
  const { preferences, sessionMessage, setLocale, setTheme, setReducedMotion, commitQuality } = usePreferences()
  const { locale, theme, reducedMotion } = preferences
  const t = labels[locale]
  const dialog = useRef<HTMLDialogElement>(null)
  const body = useRef<HTMLDivElement>(null)
  const [hasMore, setHasMore] = useState(false)
  const follow = reducedMotion === null
  const reduced = state.reducedMotion
  const ready = state.loadPhase === 'ready'
  const fromSuggestion = opener?.dataset.origin === 'performance' && opener.dataset.action === 'open-detail-settings'

  useLayoutEffect(() => {
    const panel = dialog.current
    const content = body.current
    if (!opener || !panel || !content) return
    if (!panel.open) {
      panel.showModal()
      content.scrollTop = 0
      if (opener.dataset.action === 'open-detail-settings') {
        const detail = panel.querySelector<HTMLInputElement>('input[name=quality]:checked:enabled')
        const target = detail ?? panel.querySelector<HTMLElement>('#detail-activity')
        target?.focus(fromSuggestion ? { preventScroll: true } : undefined)
        if (fromSuggestion) revealSetting(content, true)
      }
    }
    const updateCue = () => {
      const bottom = content.scrollTop + content.clientHeight
      const padding = Number.parseFloat(getComputedStyle(content).paddingBottom)
      setHasMore(content.scrollHeight - bottom > padding + 1)
    }
    const observer = new ResizeObserver(() => {
      revealSetting(content, fromSuggestion)
      updateCue()
    })
    observer.observe(content)
    for (const row of content.children) observer.observe(row)
    content.addEventListener('scroll', updateCue, { passive: true })
    return () => {
      observer.disconnect()
      content.removeEventListener('scroll', updateCue)
    }
  }, [opener, fromSuggestion])

  async function chooseQuality(next: Quality) {
    // A cancelled or failed transfer must never turn into a saved preference.
    if (await runtime.setQuality(next)) commitQuality(next)
  }

  return <>
    {sessionMessage &&
      <p data-testid={opener ? undefined : 'session-warning'} aria-hidden={opener ? true : undefined}
        className="visitNotice" role="status">{sessionMessage}</p>}
    {!opener && ready && (state.qualityError || state.pendingQuality) &&
      <p className="visitNotice" role="status">{state.pendingQuality ?
        t.pending + t[state.pendingQuality] + '.' : t.failed}</p>}
    <dialog ref={dialog} id="study-settings" className="settingsPanel" data-testid="settings-panel"
      aria-labelledby="settings-heading" lang={locale}
      onClose={event => onClose(event.currentTarget)}
      onKeyDown={event => { if (event.key === 'Escape') event.stopPropagation() }}>
      <div className="settingsTitle">
        <h2 id="settings-heading">{t.title}</h2>
        <Button icon="close" data-action="close-settings" onClick={() => dialog.current?.close()}>
          {t.close}
        </Button>
        {hasMore && <svg className="settingsMore" width="40" height="12" viewBox="0 0 40 12"
          fill="none" stroke="currentColor" role="img" aria-label={t.scroll}>
          <title>{t.scroll}</title>
          <path d="M13 3l7 6 7-6" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
        </svg>}
      </div>
      <div ref={body} className="settingsBody" onFocusCapture={event => revealSetting(event.currentTarget, fromSuggestion)}>
        {opener && sessionMessage &&
          <p data-testid="session-warning" className="visitNotice" role="status">{sessionMessage}</p>}
        <ChoiceGroup name="locale" title={t.language} options={[['vi','Tiếng Việt'], ['en','English']]}
          value={locale} onSelect={setLocale} />
        <ChoiceGroup name="theme" title={t.theme} options={[['light',t.light], ['dark',t.dark]]}
          value={theme} onSelect={setTheme} />
        <ChoiceGroup name="quality" title={t.detail} options={[['full',t.full], ['low',t.low]]}
          value={state.pendingQuality ?? state.quality} onSelect={chooseQuality} disabled={!ready || !!state.journey?.busy}
          description="detail-activity" />
        <QualityNotice state={state} locale={locale} />
        <div className="motionSettings" role="group" aria-labelledby="motion-name" aria-describedby="motion-status">
          <h3 id="motion-name">{t.movement}</h3>
          <div className="settingsPair">
            <Button data-action="reduce-motion" data-reduced={reduced} aria-describedby="motion-status"
              onClick={() => setReducedMotion(!reduced)}>{reduced ? t.disable : t.enable}</Button>
            <Button data-action="follow-motion" aria-pressed={follow}
              onClick={() => setReducedMotion(null)}>{t.system}</Button>
          </div>
          <p id="motion-status" className="settingNote" role="status">
            {reduced ? t.active : t.inactive} {follow ? t.follows : t.custom}
            {state.paused && <> {t.paused}</>}
          </p>
        </div>
      </div>
    </dialog>
  </>
}
