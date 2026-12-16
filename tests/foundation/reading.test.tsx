// @vitest-environment jsdom
import { StrictMode } from 'react'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { foundationContent } from '../../src/foundation/config/content'
import { VIXIE_ANCHOR_ID, type AnchorProjection } from '../../src/foundation/runtime/anchors'
import { AnchorSwitch, SceneAnchor } from '../../src/foundation/ui/SceneAnchor'
import { ReadingPanel } from '../../src/foundation/ui/ReadingPanel'

const project = foundationContent.projects.find(item => item.id === 'vixie-mobile')!
const ready = { specimen: 'lab', loadPhase: 'ready', hidden: false, anchorStudy: false, journey: null } as const
const props = () => ({
  locale: 'vi' as const, menuOpen: false, onRead: vi.fn(), onLeave: vi.fn(), onSettings: vi.fn(),
})

beforeEach(() => {
  vi.stubGlobal('scrollBy', vi.fn())
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('crystal and reading page', () => {
  it('tracks CSS coordinates without rebuilding the page or leaving a subscription behind', () => {
    type Listener = (projection: AnchorProjection | null) => void
    const listeners = new Set<Listener>()
    const runtime = {
      subscribeAnchor(listener: Listener) {
        listeners.add(listener)
        listener(null)
        return () => { listeners.delete(listener) }
      },
    }
    const emit = (point: AnchorProjection | null) => act(() => listeners.forEach(update => update(point)))
    const point: AnchorProjection = {
      id: VIXIE_ANCHOR_ID, objectId: 'crystal_cluster', meshId: 'crystal_0', depth: 3,
      x: 12.5, y: 78.25, width: 320, height: 240,
      world: [0, 0, 1], visible: true, inFrame: true, occluded: false,
    }
    const tree = render(<StrictMode><SceneAnchor runtime={runtime} /><ReadingPanel {...props()} /></StrictMode>)
    expect(listeners.size).toBe(1)
    const marker = screen.getByTestId('scene-anchor')
    expect(marker.hidden).toBe(true)
    expect(marker.closest('[aria-hidden="true"]')).not.toBeNull()
    emit(point)
    expect([marker.hidden, marker.style.left, marker.style.top]).toEqual([false, '12.5px', '78.25px'])
    const trigger = screen.getByRole('button', { name: 'Đọc về Vixie' })
    fireEvent.click(trigger)
    const heading = screen.getByRole('heading', { name: project.title })
    for (const element of [marker, screen.getByTestId('reading-marker'), screen.getByTestId('reading-panel'), trigger]) {
      expect(element.dataset.anchorId).toBe(VIXIE_ANCHOR_ID)
    }
    emit({ ...point, x: 102 })
    expect(marker.style.left).toBe('102px')
    for (const lost of [
      { ...point, visible: false, occluded: true },
      { ...point, visible: false, inFrame: false }, null,
    ]) {
      emit(lost)
      expect(marker.hidden).toBe(true)
      expect(marker.dataset.occluded).toBe(String(!!lost?.occluded))
      expect(document.activeElement).toBe(heading)
      expect(screen.getByTestId('reading-source').getAttribute('href')).toBe(project.link)
    }
    emit(point)
    expect(marker.hidden).toBe(false)
    tree.unmount()
    expect(listeners.size).toBe(0)
  })

  it('can read before WebGL starts and when the marker is unavailable', async () => {
    const user = userEvent.setup()
    const toggle = vi.fn()
    const options = props()
    const tree = (offline: boolean) => <>
      <AnchorSwitch locale="vi" state={{ ...ready, loadPhase: offline ? 'error' : 'ready' }} onToggle={toggle} />
      <ReadingPanel {...options} />
    </>
    const view = render(tree(true))
    const mark = screen.getByRole('button', { name: 'Bật dấu tinh thể' })
    expect(mark.getAttribute('aria-disabled')).toBe('true')
    expect(document.getElementById(mark.getAttribute('aria-describedby')!)?.textContent).toContain('sẵn sàng')
    fireEvent.click(mark)
    expect(toggle).not.toHaveBeenCalled()
    expect(screen.getByTestId('reading-intro').textContent).toContain(project.title)
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.queryByTestId('reading-source')).toBeNull()
    const trigger = screen.getByRole('button', { name: 'Đọc về Vixie' })
    expect(screen.getByRole('link').getAttribute('href')).toBe('#' + trigger.id)
    await user.click(trigger)
    expect(options.onRead).toHaveBeenCalled()
    expect(screen.getByTestId('reading-description').textContent).toContain('hình nền động')
    view.rerender(tree(false))
    expect(document.activeElement).toBe(screen.getByRole('heading'))
    await user.click(mark)
    expect(toggle).toHaveBeenCalledWith(true)
    expect(screen.getByTestId('reading-panel').hidden).toBe(false)
  })

  it('does not trap Tab; Escape and the close button each restore the actual opener', async () => {
    const user = userEvent.setup()
    const options = props()
    render(<><ReadingPanel {...options} /><button>After</button></>)
    await user.tab()
    const trigger = screen.getByRole('button', { name: 'Đọc về Vixie' })
    expect(document.activeElement).toBe(trigger)
    await user.keyboard('{Enter}')
    expect(document.activeElement).toBe(screen.getByRole('heading'))
    await user.tab()
    const settings = screen.getByRole('button', { name: 'Tùy chọn' })
    expect(document.activeElement).toBe(settings)
    await user.keyboard('[Space]')
    expect(options.onSettings).toHaveBeenCalledWith(settings)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByTestId('reading-source'))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Trang sách' }))
    for (const variant of ['panel', 'plain']) {
      await user.keyboard('{ArrowRight}')
      expect(screen.getByTestId('reading-panel').dataset.variant).toBe(variant)
    }
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Đóng bài' }))
    await user.tab()
    expect(document.activeElement).toBe(screen.getByText('After'))
    await user.keyboard('{Escape}')
    expect(trigger.getAttribute('aria-expanded')).toBe('true')
    await user.tab({ shift: true })
    await user.keyboard('{Escape}')
    expect(document.activeElement).toBe(trigger)
    expect(trigger.getAttribute('aria-expanded')).toBe('false')
    await user.keyboard('[Space]')
    expect(screen.getByTestId('reading-panel').dataset.variant).toBe('plain')
    await user.click(screen.getByRole('button', { name: 'Đóng bài' }))
    expect(document.activeElement).toBe(trigger)
    expect(options.onLeave).toHaveBeenCalledTimes(2)
  })

  it('keeps one link, the image fallback and the current frame through language and menu changes', () => {
    const options = props()
    const view = render(<ReadingPanel {...options} />)
    fireEvent.click(screen.getByRole('button', { name: 'Đọc về Vixie' }))
    const panel = screen.getByTestId('reading-panel')
    expect(document.querySelector('#projects, #vixie-mobile, article')).toBeNull()
    const link = screen.getByTestId('reading-source')
    const photo = screen.getByRole('img')
    expect(photo.getAttribute('src')).toBe(project.images[0])
    const image = screen.getByTestId('reading-image')
    expect(image.querySelector('figcaption')?.textContent).toBe('Hình nền động của Vixie.')
    fireEvent.error(photo)
    expect(image.textContent).toBe('Không xem được ảnh Vixie.')
    expect(image.querySelector('figcaption')).toBeNull()
    link.focus()
    view.rerender(<ReadingPanel {...options} locale="en" menuOpen />)
    fireEvent.keyDown(link, { key: 'Escape' })
    expect(document.activeElement).toBe(link)
    expect(screen.getByRole('link', { name: 'Source code: Vixie' })).toBe(link)
    expect(link.getAttribute('href')).toBe(project.link)
    expect(screen.getByTestId('reading-description').textContent).toBe(project.description)
    expect(image.querySelector('[data-state="error"]')?.textContent).toBe('Vixie image unavailable.')
    expect(image.querySelector('figcaption')).toBeNull()
    expect(screen.getByTestId('reading-panel')).toBe(panel)
    expect(panel.dataset.variant).toBe('book')
    expect(options.onLeave).not.toHaveBeenCalled()
  })
})
