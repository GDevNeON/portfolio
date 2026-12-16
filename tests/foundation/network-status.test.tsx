// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { RuntimeController } from '../../src/foundation/runtime/RuntimeController'
import type { JourneyState, RuntimeSnapshot } from '../../src/foundation/runtime/types'
import { RuntimeStatus } from '../../src/foundation/ui/RuntimeStatus'
import { JourneyStatus } from '../../src/foundation/ui/JourneyStatus'
import { ContentSurface } from '../../src/foundation/ui/ContentSurface'
import { foundationContent } from '../../src/foundation/config/content'

afterEach(cleanup)

const online = { offline: false, resuming: false, resumed: false }
const offline = { ...online, offline: true }
const resuming = { ...online, resuming: true }
const resumed = { ...online, resumed: true }
const copies = {
  vi: {
    offline: 'Mất kết nối. Bạn vẫn xem được phần đã tải.',
    resuming: 'Đã kết nối lại. Đang tải tiếp.', resumed: 'Đã kết nối lại.',
    failed: 'Cảnh gặp sự cố khi mở. Thử tải lại cảnh hoặc đọc nội dung bên dưới.',
    again: 'Lần thử này chưa mở được cảnh. Bạn vẫn có thể đọc nội dung bên dưới.',
    retry: 'Thử lại cảnh',
    warning: 'Một chi tiết chưa tải được. Bạn có thể tiếp tục xem cảnh.',
    section: 'Lần thử này chưa mở được chặng 2.',
  },
  en: {
    offline: 'You’re offline. Loaded content is still available.',
    resuming: 'Connection restored. Loading resumed.', resumed: 'Connection restored.',
    failed: 'This scene couldn’t open. Retry the scene or read the content below.',
    again: 'The retry couldn’t open the scene. You can still read the content below.',
    retry: 'Retry scene',
    warning: 'One detail couldn’t load. You can keep exploring the scene.',
    section: 'This attempt couldn’t open section 2.',
  },
}
const section: JourneyState = {
  status: 'ready', section: 'lab', busy: false, blocked: false,
  direction: 1, loading: null, warningIds: ['annex-detail'],
}
function fixture(locale: keyof typeof copies) {
  const runtime = new RuntimeController()
  const base: RuntimeSnapshot = {
    ...runtime.getSnapshot(), lifecycle: 'ready', loadPhase: 'ready', network: online,
  }
  const ui = (patch: Partial<RuntimeSnapshot>) => {
    const state = { ...base, ...patch }
    return <>
      <RuntimeStatus runtime={runtime} locale={locale} state={state}
        journeyMessage={state.journey ? 'Study' : undefined} />
      {state.journey && <JourneyStatus journey={state.journey} locale={locale}
        paused={false} locked={false} canRetry onRetry={() => runtime.retryJourney()} />}
      <ContentSurface locale={locale} />
    </>
  }
  return { runtime, ui }
}

describe.each(['vi', 'en'] as const)('network and recovery (%s)', locale => {
  const copy = copies[locale]
  it('changes one live milestone at a time and stays quiet on repeated snapshots', () => {
    const { ui } = fixture(locale)
    const { rerender } = render(ui({}))
    const region = screen.getByRole('status')
    expect(region.getAttribute('aria-atomic')).toBe('true')
    expect(screen.queryByTestId('network-status')).toBeNull()
    const observer = new MutationObserver(() => {})
    observer.observe(region, { subtree: true, childList: true, characterData: true })
    for (const [key, network] of [['offline', offline], ['resuming', resuming], ['resumed', resumed]] as const) {
      rerender(ui({ network }))
      expect(region.getAttribute('data-network')).toBe(key)
      expect(screen.getByTestId('network-status').textContent).toBe(copy[key])
      expect(screen.getByRole('status')).toBe(region)
      expect(observer.takeRecords().length).toBeGreaterThan(0)
      rerender(ui({ network: { ...network }, ambientSeconds: 2, completedItems: 4 }))
      expect(observer.takeRecords()).toHaveLength(0)
    }
    rerender(ui({ network: online }))
    expect(screen.queryByTestId('network-status')).toBeNull()
    observer.disconnect()
  })

  it('separates the loading milestone from a notice without changing the standalone label', () => {
    const { ui } = fixture(locale)
    const transfer = { lifecycle: 'loading', loadPhase: 'transfer', reducedMotion: false } as const
    const label = locale === 'vi' ? 'Đang tải thế giới' : 'Loading the world'
    const motion = locale === 'vi' ? 'Đang giảm chuyển động.' : 'Reduced motion is on.'
    const { rerender } = render(ui(transfer))
    const region = screen.getByRole('status')
    expect(region.textContent).toBe(label)
    rerender(ui({ ...transfer, network: offline }))
    expect(region.textContent).toBe(label + '. ' + copy.offline)
    rerender(ui({ ...transfer, reducedMotion: true, network: offline }))
    expect(region.textContent).toBe(label + '. ' + motion + ' ' + copy.offline)
    rerender(ui({ ...transfer, loadPhase: 'preparing', reducedMotion: true }))
    const preparing = locale === 'vi' ? 'Sắp sẵn sàng, vui lòng chờ thêm một chút.' : 'Almost ready. Please wait a little longer.'
    expect(region.textContent).toBe(preparing + ' ' + motion)
  })

  it('leaves the primary failure first and keeps the same retry control across attempts', () => {
    const { ui, runtime } = fixture(locale)
    const retry = vi.spyOn(runtime, 'retry').mockResolvedValue(false)
    const error = { lifecycle: 'failed', loadPhase: 'error', network: offline } as const
    const { rerender } = render(ui(error))
    const region = screen.getByRole('status')
    expect(region.textContent).toBe(copy.failed + ' ' + copy.offline)
    const button = screen.getByRole('button', { name: copy.retry })
    fireEvent.click(button)
    expect(retry).toHaveBeenCalledTimes(1)
    rerender(ui({ lifecycle: 'recovering', loadPhase: 'transfer', network: resuming }))
    expect(button.getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(button)
    expect(retry).toHaveBeenCalledTimes(1)
    rerender(ui({ ...error, retryFailed: true }))
    expect(screen.getByTestId('runtime-recovery').getAttribute('data-state')).toBe('retry-failed')
    expect(region.textContent).toBe(copy.again + ' ' + copy.offline)
    expect(screen.getByRole('button', { name: copy.retry })).toBe(button)
    expect(button.getAttribute('aria-disabled')).toBe('false')
    retry.mockRestore()
  })

  it('never substitutes a whole-scene failure for a missing detail or a failed adjacent section', () => {
    const { ui } = fixture(locale)
    const { rerender } = render(ui({ journey: section }))
    const live = screen.getByRole('status')
    const warning = screen.getByTestId('detail-warning')
    expect(warning.textContent).toBe(copy.warning)
    expect(warning.closest('[aria-live], [role=status], [role=alert]')).toBeNull()
    expect(live.textContent).toContain(copy.warning.split('.')[0])
    expect(screen.queryByTestId('runtime-recovery')).toBeNull()
    rerender(ui({ journey: { ...section, status: 'error', blocked: true, retryFailed: true },
      mode: 'reading', network: offline, reducedMotion: true }))
    expect(screen.getByText(copy.section)).toBeTruthy()
    expect(live.textContent).not.toMatch(/\.\./)
    expect(screen.getByRole('status')).toBe(live)
    expect(screen.queryByTestId('runtime-recovery')).toBeNull()
    expect(screen.queryByRole('button', { name: copy.retry })).toBeNull()
  })

  it('preserves project and contact links, DOM order and focus during offline and retry', () => {
    const { ui } = fixture(locale)
    const { rerender } = render(ui({}))
    const links = screen.getAllByRole('link')
    expect(links.map(a => a.getAttribute('href'))).toEqual([
      ...foundationContent.projects.map(p => p.link), 'mailto:' + foundationContent.email, foundationContent.github,
    ])
    links[0].focus()
    for (const patch of [
      { network: offline, lifecycle: 'failed', loadPhase: 'error' },
      { network: resuming, lifecycle: 'recovering', loadPhase: 'transfer' },
      { network: resumed, lifecycle: 'ready', loadPhase: 'ready' },
    ] as const) {
      rerender(ui({ ...patch, mode: 'reading' }))
      expect(document.activeElement).toBe(links[0])
      expect(screen.getAllByRole('link').every((node, i) => node === links[i])).toBe(true)
      expect(screen.getAllByRole('article')).toHaveLength(3)
      expect(screen.getByRole('status').textContent).not.toMatch(/\.\./)
    }
  })
})
