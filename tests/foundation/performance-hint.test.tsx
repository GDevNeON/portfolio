// @vitest-environment jsdom
import { StrictMode, useState } from 'react'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { PerformanceHint } from '../../src/foundation/ui/PerformanceHint'

function fixture() {
  const runtime = { dismissSlowHint: vi.fn() }
  const onSettings = vi.fn()
  const tree = (visible: boolean, locale: 'vi' | 'en' = 'vi') => <StrictMode>
    <button>Previous</button>
    <PerformanceHint visible={visible} locale={locale} runtime={runtime} onSettings={onSettings} />
    {/* user-event finds tab stops by selector and omits native summary; this fixture supplies tabindex. */}
    <details><summary tabIndex={0}>Explore</summary></details>
    <textarea aria-label="Draft" />
  </StrictMode>
  return { runtime, onSettings, tree }
}

beforeEach(() => {
  vi.stubGlobal('scrollBy', vi.fn())
})

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('active-frame performance invitation', () => {
  it('announces only its message and never changes quality or focus on arrival', () => {
    const { tree, runtime, onSettings } = fixture()
    const view = render(tree(false))
    const status = screen.getByRole('status')
    expect(status.textContent).toBe('')
    expect(screen.queryByTestId('performance-hint')).toBeNull()
    const active = screen.getByText('Previous')
    active.focus()
    view.rerender(tree(true))
    expect(screen.getByRole('status')).toBe(status)
    expect(status.textContent).toBe('Cảnh đang chạy chậm; đổi mức chi tiết nếu muốn')
    expect(status.getAttribute('aria-atomic')).toBe('true')
    expect(document.activeElement).toBe(active)
    expect(screen.queryByRole('alert')).toBeNull()
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(onSettings).not.toHaveBeenCalled()
    expect(runtime.dismissSlowHint).not.toHaveBeenCalled()
  })

  it('uses the actual opener for the detail group, keeps both controls when translated and allows Tab to leave', async () => {
    const user = userEvent.setup()
    const { tree, runtime, onSettings } = fixture()
    const view = render(tree(true))
    screen.getByText('Previous').focus()
    await user.tab()
    const open = screen.getByRole('button', { name: 'Xem mức chi tiết' })
    expect(document.activeElement).toBe(open)
    expect(open.getAttribute('aria-haspopup')).toBe('dialog')
    expect(open.getAttribute('aria-controls')).toBe('study-settings')
    expect(open.dataset.action).toBe('open-detail-settings')
    expect(open.getAttribute('aria-describedby')).toBe(screen.getByRole('status').id)
    await user.keyboard('{Enter}')
    expect(onSettings).toHaveBeenCalledWith(open)
    expect(runtime.dismissSlowHint).not.toHaveBeenCalled()
    const skip = screen.getByRole('button', { name: 'Bỏ qua gợi ý' })
    view.rerender(tree(true, 'en'))
    expect(screen.getByRole('status').textContent).toBe('The scene is running slowly. You can change the detail level.')
    expect(screen.getByRole('button', { name: 'View detail settings' })).toBe(open)
    expect(screen.getByRole('button', { name: 'Dismiss suggestion' })).toBe(skip)
    await user.tab()
    expect(document.activeElement).toBe(skip)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByText('Explore'))
    expect(onSettings).toHaveBeenCalledTimes(1)
  })

  it('sends a single dismissal and returns the disappearing action to the adjacent disclosure', async () => {
    const user = userEvent.setup()
    const dismiss = vi.fn()
    const settings = vi.fn()
    const reveal = vi.fn()
    function Example() {
      const [show, setShow] = useState(true)
      return <><PerformanceHint locale="en" visible={show} onSettings={settings}
        runtime={{ dismissSlowHint: () => { dismiss(); setShow(false) } }} />
        <details><summary>Explore</summary></details></>
    }
    render(<StrictMode><Example /></StrictMode>)
    const next = screen.getByText('Explore')
    next.scrollIntoView = reveal
    screen.getByRole('button', { name: 'Dismiss suggestion' }).focus()
    await user.keyboard('[Space]')
    expect(dismiss).toHaveBeenCalledTimes(1)
    expect(settings).not.toHaveBeenCalled()
    expect(screen.getByRole('status').textContent).toBe('')
    expect(screen.queryByTestId('performance-hint')).toBeNull()
    expect(document.activeElement).toBe(next)
    expect(reveal).toHaveBeenCalledWith({ block: 'nearest', behavior: 'instant' })
  })

  it('keeps the current line and text selection through arrival and withdrawal; leaves an offscreen control alone', () => {
    const { tree } = fixture()
    const view = render(tree(false))
    const draft = screen.getByRole('textbox') as HTMLTextAreaElement
    draft.focus()
    fireEvent.change(draft, { target: { value: 'Vixie · tạm ghi' } })
    draft.setSelectionRange(2, 9, 'backward')
    let offscreen = false
    vi.spyOn(draft, 'getBoundingClientRect').mockImplementation(() => {
      const top = offscreen ? -200 : screen.queryByTestId('performance-hint') ? 322 : 178
      return new DOMRect(16, top, 288, 96)
    })
    view.rerender(tree(true))
    expect(scrollBy).toHaveBeenLastCalledWith({ top: 144, behavior: 'instant' })
    view.rerender(tree(false))
    expect(scrollBy).toHaveBeenLastCalledWith({ top: -144, behavior: 'instant' })
    offscreen = true
    view.rerender(tree(true))
    view.rerender(tree(false))
    expect(scrollBy).toHaveBeenCalledTimes(2)
    expect(document.activeElement).toBe(draft)
    expect([draft.selectionStart, draft.selectionEnd, draft.selectionDirection]).toEqual([2, 9, 'backward'])
  })
})
