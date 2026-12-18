// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { MeasurementReceipt, MeasurementSnapshot } from '../../src/foundation/diagnostics/metrics'
import { MeasurementControl } from '../../src/foundation/ui/MeasurementControl'

const guard = vi.hoisted(() => ({ enabled: true }))
vi.mock('../../src/foundation/diagnostics/metrics', () => ({ isMeasurementView: () => guard.enabled }))

afterEach(() => {
  cleanup()
  guard.enabled = true
})

function fixture() {
  const snapshot = { version: 1, cameraProgress: .34 } as MeasurementSnapshot
  let finish!: (receipt: MeasurementReceipt) => void
  const result = new Promise<MeasurementReceipt>(resolve => { finish = resolve })
  const runtime = { measurementSnapshot: vi.fn(() => snapshot), collectFrameMetrics: vi.fn(() => result) }
  const mounted = render(<>
    <div id="study-view" data-testid="viewport" tabIndex={0} />
    <MeasurementControl runtime={runtime} locale="vi" />
  </>)
  const view = screen.getByTestId('viewport')
  const center = vi.fn()
  view.scrollIntoView = center
  return { runtime, finish, snapshot, view, center, mounted }
}

describe('local production measurement controls', () => {
  it('renders nothing outside the measurement route and never fires on render', () => {
    guard.enabled = false
    const { runtime } = fixture()
    expect(screen.queryByRole('button')).toBeNull()
    expect(screen.queryByTestId('measurement-result')).toBeNull()
    expect(runtime.measurementSnapshot).not.toHaveBeenCalled()
    expect(runtime.collectFrameMetrics).not.toHaveBeenCalled()
  })

  it('takes a standalone snapshot at the current angle without starting or moving the camera', () => {
    const { runtime, snapshot, center } = fixture()
    expect(runtime.measurementSnapshot).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Ghi thông số' }))
    expect(runtime.measurementSnapshot).toHaveBeenCalledTimes(1)
    expect(runtime.collectFrameMetrics).not.toHaveBeenCalled()
    expect(center).not.toHaveBeenCalled()
    const node = screen.getByTestId('measurement-snapshot')
    expect(node.hidden).toBe(true)
    expect(node.getAttribute('data-state')).toBe('complete')
    expect(node.textContent).toBe(JSON.stringify(snapshot))
    expect(screen.getByTestId('measurement-result').textContent).toBe('')
  })

  it('focuses and centers the canvas first, excludes a second action, and publishes one final JSON value', async () => {
    const { runtime, finish, view, center } = fixture()
    const button = screen.getByRole('button', { name: 'Đo khung hình' })
    const capture = screen.getByRole('button', { name: 'Ghi thông số' })
    const output = screen.getByTestId('measurement-result')
    button.focus()
    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.click(capture)
    expect(document.activeElement).toBe(view)
    expect(center).toHaveBeenCalledWith({ behavior: 'instant', block: 'center', inline: 'nearest' })
    expect(center.mock.invocationCallOrder[0]).toBeLessThan(runtime.collectFrameMetrics.mock.invocationCallOrder[0])
    expect(runtime.collectFrameMetrics).toHaveBeenCalledTimes(1)
    expect(runtime.measurementSnapshot).not.toHaveBeenCalled()
    expect(output.getAttribute('data-state')).toBe('running')
    expect(output.textContent).toBe('')
    expect(capture.hasAttribute('disabled')).toBe(true)
    const receipt = { version: 1, status: 'complete', reason: null } as MeasurementReceipt
    await act(async () => { finish(receipt) })
    expect(output.hidden).toBe(true)
    expect(output.getAttribute('data-state')).toBe('complete')
    expect(output.textContent).toBe(JSON.stringify(receipt))
    expect(button.hasAttribute('disabled')).toBe(false)
    expect(screen.getByRole('status').textContent).toContain('Đã đo xong')
  })

  it('retains partial results on interruption and does not expose exception text on unavailability', async () => {
    const { runtime, finish } = fixture()
    const button = screen.getByRole('button', { name: 'Đo khung hình' })
    fireEvent.click(button)
    const partial = { version: 1, status: 'error', reason: 'resize' } as MeasurementReceipt
    await act(async () => { finish(partial) })
    const output = screen.getByTestId('measurement-result')
    expect(output.getAttribute('data-state')).toBe('error')
    expect(output.textContent).toBe(JSON.stringify(partial))
    runtime.measurementSnapshot.mockImplementationOnce(() => { throw new Error('private error') })
    runtime.collectFrameMetrics.mockRejectedValueOnce(new Error('private error'))
    fireEvent.click(screen.getByRole('button', { name: 'Ghi thông số' }))
    expect(screen.getByTestId('measurement-snapshot').getAttribute('data-state')).toBe('error')
    await act(async () => { fireEvent.click(button) })
    expect(output.textContent).toContain('measurement-unavailable')
    expect(document.body.textContent).not.toContain('private error')
    expect(button.hasAttribute('disabled')).toBe(false)
  })

  it('does not send a sample when the viewport has been unmounted', () => {
    const runtime = { measurementSnapshot: vi.fn(), collectFrameMetrics: vi.fn() }
    render(<MeasurementControl runtime={runtime} locale="en" />)
    fireEvent.click(screen.getByRole('button', { name: 'Measure frames' }))
    expect(screen.getByRole('status').textContent).toContain('interrupted')
    expect(runtime.collectFrameMetrics).not.toHaveBeenCalled()
  })
})
