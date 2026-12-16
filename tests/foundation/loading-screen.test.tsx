// @vitest-environment jsdom
import { createRef } from 'react'
import { afterEach, describe, expect, it } from 'vitest'
import { cleanup, render, screen } from '@testing-library/react'
import { RuntimeController } from '../../src/foundation/runtime/RuntimeController'
import type { RuntimeSnapshot } from '../../src/foundation/runtime/types'
import type { LoadState } from '../../src/foundation/loading/loadState'
import { RuntimeBoundary } from '../../src/foundation/ui/RuntimeBoundary'
import { RuntimeStatus } from '../../src/foundation/ui/RuntimeStatus'

afterEach(cleanup)

const transfer: LoadState = {
  generation: 3, phase: 'transferring', step: 'transfer', slow: null, assets: [], warningIds: [],
  basis: 'bytes', loaded: 1, total: 3, percent: 33, completedItems: 0, totalItems: 1,
}
const preparing: LoadState = {
  ...transfer, phase: 'preparing', step: 'compile', loaded: 3, percent: 100, completedItems: 1,
}

function fixture() {
  const runtime = new RuntimeController()
  const host = createRef<HTMLDivElement>()
  const reading = createRef<HTMLDivElement>()
  return (patch: Partial<RuntimeSnapshot>, locale: 'vi' | 'en' = 'vi') => {
    const state: RuntimeSnapshot = { ...runtime.getSnapshot(), lifecycle: 'loading', ...patch }
    return <>
      <a href="#projects">Projects</a>
      <RuntimeStatus runtime={runtime} state={state} locale={locale} />
      <RuntimeBoundary state={state} reading={reading} host={host} onExplore={() => {}} locale={locale}>
        <details className="labControls"><summary>Study</summary></details>
      </RuntimeBoundary>
      <div id="projects" ref={reading} />
    </>
  }
}

describe('initial scene transfer', () => {
  it('keeps the greeting but invents no percentage before the manifest is frozen', () => {
    render(fixture()({ loading: null }))
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(screen.queryByTestId('loading-percent')).toBeNull()
    expect(screen.getByRole('heading').textContent).toBe('Khám phá thế giới của NeON.')
    expect(screen.getByTestId('loading-path').getAttribute('aria-hidden')).toBe('true')
    expect(screen.getByTestId('interactive-viewport').hasAttribute('inert')).toBe(true)
  })

  it('uses the manifest percentage, not rounded bytes or legacy item totals; ticks are not live', () => {
    const ui = fixture()
    const { rerender } = render(ui({ loading: transfer }))
    const live = screen.getByRole('status')
    const observer = new MutationObserver(() => {})
    observer.observe(live, { childList: true, subtree: true, characterData: true })
    const progress = screen.getByRole('progressbar', { name: 'Đang tải thế giới', description: 'Theo số byte đã nhận.' })
    expect(progress.getAttribute('value')).toBe('33')
    rerender(ui({ loading: { ...transfer, loaded: 2, percent: 66 } }))
    expect(progress.getAttribute('value')).toBe('66')
    expect(screen.getByTestId('loading-percent').textContent).toBe('66%')
    expect(observer.takeRecords()).toHaveLength(0)
    observer.disconnect()
    expect(screen.getByRole('status')).toBe(live)
    expect(live.textContent).toBe('Đang tải thế giới')
    expect(live.contains(progress)).toBe(false)
  })

  it('distinguishes items and slow actual steps, including a cached zero-item scene', () => {
    const ui = fixture()
    const { rerender } = render(ui({ loading: { ...transfer, basis: 'items', loaded: 0, percent: 0,
      total: 1, slow: 'stalled' } }, 'en'))
    const progress = screen.getByRole('progressbar', { name: 'Loading the world', description: 'Based on items loaded.' })
    expect(progress.getAttribute('value')).toBe('0')
    expect(screen.getByRole('status').textContent).toBe('Loading is taking longer than expected. Receiving scene data.')
    rerender(ui({ loadPhase: 'preparing', loading: { ...preparing, slow: 'preparing',
      basis: 'items', total: 0, loaded: 0, totalItems: 0, completedItems: 0 } }, 'en'))
    expect(progress.getAttribute('value')).toBe('100')
    expect(screen.getByRole('status').textContent).toBe('Loading is taking longer than expected. Preparing materials.')
    expect(screen.getByTestId('loading-screen').textContent).toContain('Almost ready. Please wait a little longer.')
  })

  it('presents 100% as preparation through verification, decode, compile and first draw', () => {
    const ui = fixture()
    const { rerender } = render(ui({ loading: transfer }))
    const link = screen.getByRole('link')
    link.focus()
    const viewport = screen.getByTestId('interactive-viewport')
    for (const step of ['verify', 'decode', 'compile', 'draw'] as const) {
      const phase = step === 'verify' ? 'transferring' : step === 'decode' ? 'decoding' : 'preparing'
      rerender(ui({ loading: { ...preparing, phase, step }, loadPhase: 'preparing' }))
      expect(screen.getByRole('status').textContent).toBe('Sắp sẵn sàng, vui lòng chờ thêm một chút')
      expect(screen.getByTestId('loading-percent').textContent).toBe('100%')
      expect(document.activeElement).toBe(link)
    }
    rerender(ui({ lifecycle: 'ready', loadPhase: 'ready', loading: { ...preparing, phase: 'ready', step: null } }))
    expect(screen.queryByTestId('loading-screen')).toBeNull()
    expect(document.activeElement).toBe(link)
    expect(screen.getByTestId('interactive-viewport')).toBe(viewport)
    expect(viewport.getAttribute('tabindex')).toBe('0')
    expect(viewport.hasAttribute('inert')).toBe(false)
    rerender(ui({ loading: { ...transfer, generation: 4 } }))
    expect(screen.queryByRole('heading')).toBeNull()
    expect(screen.getByTestId('loading-screen').dataset.generation).toBe('4')
  })

  it('gives failure and recovery priority over a stale or partially restored percentage', () => {
    const ui = fixture()
    const { rerender } = render(ui({ loading: transfer }))
    const live = screen.getByRole('status')
    rerender(ui({ lifecycle: 'failed', loadPhase: 'error', failureReason: 'asset-load',
      loading: { ...transfer, phase: 'error' } }))
    expect(screen.queryByRole('progressbar')).toBeNull()
    expect(live.textContent).toContain('Cảnh gặp sự cố khi mở.')
    const retry = screen.getByRole('button', { name: 'Thử lại cảnh' })
    retry.focus()
    rerender(ui({ lifecycle: 'recovering', loading: preparing, loadPhase: 'preparing' }))
    expect(live.textContent).toContain('Đang mở lại cảnh.')
    expect(document.activeElement).toBe(retry)
    expect(screen.queryByTestId('loading-screen')).toBeNull()
  })
})
