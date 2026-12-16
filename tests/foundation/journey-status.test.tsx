// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { JourneyState, RuntimeSnapshot } from '../../src/foundation/runtime/types'
import type { LoadState } from '../../src/foundation/loading/loadState'
import { RuntimeController } from '../../src/foundation/runtime/RuntimeController'
import { JourneyCommand, JourneyStatus } from '../../src/foundation/ui/JourneyStatus'
import { RuntimeStatus } from '../../src/foundation/ui/RuntimeStatus'
import { LabControls } from '../../src/foundation/lab/LabControls'

afterEach(cleanup)
const transfer: LoadState = {
  generation: 2, phase: 'transferring', step: 'transfer', slow: null, assets: [], warningIds: [],
  basis: 'bytes', loaded: 1, total: 3, percent: 33, completedItems: 0, totalItems: 1,
}
const waiting: JourneyState = {
  direction: 1, section: 'lab', status: 'waiting', blocked: true,
  busy: false, loading: transfer, warningIds: [],
}
const available: JourneyState = { ...waiting, status: 'available', blocked: false, loading: null }
const reverse: JourneyState = { ...waiting, section: 'annex', direction: -1 }

function panel(journey: JourneyState, locale: 'vi' | 'en' = 'vi', retry = vi.fn(), paused = false) {
  return <JourneyStatus journey={journey} locale={locale} paused={paused} locked={paused} canRetry onRetry={retry} />
}

describe('journey progress and recovery', () => {
  it('does not invent waiting numbers or a second live region', () => {
    const { rerender } = render(panel({ ...waiting, loading: null }))
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.queryByTestId('journey-percent')).toBeNull()
    expect(screen.queryByRole('status')).toBeNull()
    rerender(panel(waiting))
    expect(screen.getByTestId('journey-status').textContent).toContain('Chờ một chút để tiếp tục hành trình — 33%')
    const bar = screen.getByRole('progressbar', { name: 'Tiến độ chặng 2', description: 'Theo số byte đã nhận.' })
    expect(bar.getAttribute('value')).toBe('33')
    expect(bar.getAttribute('max')).toBe('100')
  })

  it('keeps progress during real drawing and distinguishes a parked payload', () => {
    const full = { ...transfer, percent: 100, loaded: 3, completedItems: 1 }
    const { rerender } = render(panel({ ...waiting, loading: full, status: 'prefetching', blocked: false }))
    expect(screen.getByTestId('journey-status').textContent).toContain('Đã nhận dữ liệu chặng 2')
    expect(screen.getByTestId('journey-status').textContent).toContain('Chọn mốc 3')
    expect(screen.queryByText(/vui lòng chờ/)).toBeNull()
    const progress = screen.getByRole('progressbar')
    rerender(panel({ ...waiting, loading: { ...full, phase: 'preparing', step: 'compile', slow: 'preparing' } }))
    expect(screen.getByRole('progressbar')).toBe(progress)
    expect(screen.getByText('Việc tải đang chậm hơn dự kiến. Đang chuẩn bị vật liệu.')).toBeTruthy()
    expect(screen.getByText('Sắp sẵn sàng, vui lòng chờ thêm một chút')).toBeTruthy()
    rerender(panel(available))
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByText('Chặng 2 đã sẵn sàng.')).toBeTruthy()
  })

  it('does not present a suspended variant’s percentage during a detail change', () => {
    render(<JourneyStatus journey={waiting} paused={false} locale="en" locked changing canRetry={false} onRetry={vi.fn()} />)
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.getByText('Changing the detail level.')).toBeTruthy()
  })

  it('uses the reverse direction, item description and a real pause explanation', () => {
    const { rerender } = render(panel({ ...reverse, loading: { ...transfer, basis: 'items' } }, 'en'))
    expect(screen.getByRole('progressbar', { name: 'Section 1 progress', description: 'Based on items loaded.' })).toBeTruthy()
    expect(screen.getByText('You can still move to stop 5.')).toBeTruthy()
    rerender(panel({ ...reverse, status: 'available', blocked: false }, 'en', vi.fn(), true))
    expect(screen.getByText('Resume motion to choose a stop.')).toBeTruthy()
    expect(screen.queryByText(/Choose stop/)).toBeNull()
  })

  it('offers one nearby retry for a required failure; a missing detail does not invent a barrier', () => {
    const retry = vi.fn()
    const { rerender } = render(panel({ ...waiting, status: 'error' }, 'vi', retry))
    expect(screen.queryByRole('progressbar')).toBeNull()
    fireEvent.click(screen.getByRole('button', { name: 'Thử lại chặng 2' }))
    expect(retry).toHaveBeenCalledOnce()
    rerender(panel({ ...available, warningIds: ['inlay'] }, 'en'))
    const warning = screen.getByTestId('detail-warning')
    expect(warning.textContent).toBe('One detail couldn’t load. You can keep exploring the scene.')
    expect(warning.querySelector('strong')?.textContent).toBe('One detail couldn’t load.')
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.getByText('Section 2 is ready.')).toBeTruthy()
  })

  it('prioritizes full runtime recovery and keeps percent changes out of the shared live region', () => {
    const runtime = new RuntimeController()
    const state: RuntimeSnapshot = { ...runtime.getSnapshot(), loadPhase: 'ready', lifecycle: 'ready', journey: waiting }
    const study = (value: RuntimeSnapshot) =>
      <RuntimeStatus state={value} runtime={runtime} locale="vi" journeyMessage="Đang chờ chuyển chặng" />
    const { rerender } = render(study(state))
    const live = screen.getByRole('status')
    const observer = new MutationObserver(() => {})
    observer.observe(live, { childList: true, subtree: true, characterData: true })
    rerender(study({ ...state, journey: { ...waiting, loading: { ...transfer, percent: 66, loaded: 2 } } }))
    expect(observer.takeRecords()).toHaveLength(0)
    observer.disconnect()
    rerender(study({ ...state, loadPhase: 'error', lifecycle: 'failed' }))
    expect(screen.getByRole('status')).toBe(live)
    expect(live.textContent).toContain('Cảnh gặp sự cố khi mở.')
    expect(live.textContent).not.toContain('Đang chờ chuyển chặng')
  })
})

describe('fresh commands at a section boundary', () => {
  const command = (journey: JourneyState | null, to: number, click: () => void) =>
    <JourneyCommand type="button" state={{ journey, cameraProgress: journey?.section === 'annex' ? .8 : .2 }}
      destination={to} onClick={click}>Go</JourneyCommand>

  it.each(['pointer', 'Space'])('discards a held %s when the adjacent section becomes available', input => {
    const click = vi.fn()
    const { rerender } = render(command(waiting, .5, click))
    const button = screen.getByRole('button')
    button.focus()
    expect(button.getAttribute('aria-disabled')).toBe('true')
    if (input === 'pointer') fireEvent.pointerDown(button)
    else fireEvent.keyDown(button, { key: ' ' })
    rerender(command(available, .5, click))
    expect(document.activeElement).toBe(button)
    if (input === 'pointer') fireEvent.pointerUp(button)
    else fireEvent.keyUp(button, { key: ' ' })
    fireEvent.click(button)
    expect(click).not.toHaveBeenCalled()
    fireEvent.keyDown(button, { key: 'Enter' })
    fireEvent.click(button)
    expect(click).toHaveBeenCalledOnce()
  })

  it('accepts movement away from either boundary and suppresses repeated activation only in the trial', () => {
    const click = vi.fn()
    const { rerender } = render(command(waiting, 0, click))
    const button = screen.getByRole('button')
    fireEvent.click(button)
    rerender(command(reverse, 1, click))
    fireEvent.click(button)
    expect(click).toHaveBeenCalledTimes(2)
    expect(fireEvent.keyDown(button, { key: 'Enter', repeat: true })).toBe(false)
    rerender(command(reverse, .5, click))
    fireEvent.click(button)
    expect(click).toHaveBeenCalledTimes(2)
    rerender(command(null, .5, click))
    expect(fireEvent.keyDown(button, { key: 'Enter', repeat: true })).toBe(true)
  })

  it('enters only a ready original laboratory and leaves the detail-level control available', () => {
    const runtime = new RuntimeController()
    const toggle = vi.fn()
    const base: RuntimeSnapshot = { ...runtime.getSnapshot(), lifecycle: 'ready', loadPhase: 'ready',
      specimen: 'lab', assetCodec: 'baseline', mode: 'explore', hidden: false }
    const lab = (patch: Partial<RuntimeSnapshot>) => <LabControls runtime={runtime} state={{ ...base, ...patch }}
      openSettings={vi.fn()} toggleJourney={toggle} />
    const { rerender } = render(lab({ assetCodec: 'draco' }))
    const trigger = screen.getByText('Thử chuyển chặng')
    for (const patch of [{ assetCodec: 'draco' as const }, { paused: true }, { hold: true },
      { pendingQuality: 'low' as const }, { journey: { ...waiting, busy: true } }]) {
      rerender(lab(patch))
      fireEvent.click(trigger)
    }
    expect(toggle).not.toHaveBeenCalled()
    rerender(lab({}))
    fireEvent.click(trigger)
    expect(toggle).toHaveBeenCalledWith(trigger)
    rerender(lab({ journey: waiting }))
    expect(trigger.getAttribute('aria-pressed')).toBe('true')
    expect(screen.queryByLabelText('Tệp mẫu')).toBeNull()
    expect(document.querySelector('[data-action=open-detail-settings]')).not.toBeNull()
    rerender(lab({ specimen: 'tracer' }))
    expect(screen.queryByText('Thử chuyển chặng')).toBeNull()
  })
})
