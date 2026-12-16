// @vitest-environment jsdom
import { createRef, useRef, useState } from 'react'
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { PreferencesProvider } from '../../src/foundation/state/PreferencesProvider'
import { usePreferences } from '../../src/foundation/state/preferences'
import { Button, ButtonLink } from '../../src/foundation/ui/Button'
import { Icon, type IconName } from '../../src/foundation/ui/Icon'
import { ChoiceGroup } from '../../src/foundation/ui/ChoiceGroup'
import { ImageFrame, ReadingFrame } from '../../src/foundation/ui/ReadingFrame'
import { Menu, type MenuProps } from '../../src/foundation/ui/Menu'
import { foundationCopy as copy } from '../../src/foundation/ui/copy'

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

describe('native controls', () => {
  it('keeps the label on screen, the glyph out of the name and the action out of form submission', async () => {
    const user = userEvent.setup()
    const ref = createRef<HTMLButtonElement>()
    const click = vi.fn()
    const submit = vi.fn()
    render(<form onSubmit={submit}>
      <Button ref={ref} icon="retry" variant="primary" onClick={click} hint="Giữ nguyên góc nhìn.">Thử lại cảnh</Button>
    </form>)
    const action = screen.getByRole('button', { name: 'Thử lại cảnh', description: 'Giữ nguyên góc nhìn.' })
    expect(action).toBe(ref.current)
    expect(action.textContent).toBe('Thử lại cảnh')
    expect(action.getAttribute('data-variant')).toBe('primary')
    expect(action.querySelector('svg')?.getAttribute('aria-hidden')).toBe('true')
    await user.tab()
    expect(document.activeElement).toBe(action)
    await user.keyboard('{Enter}[Space]')
    expect(click).toHaveBeenCalledTimes(2)
    expect(submit).not.toHaveBeenCalled()
  })

  it('does not rely on focus, color or title to explain a disabled action', async () => {
    const user = userEvent.setup()
    const click = vi.fn()
    const reason = 'Thử lại cảnh để chọn góc.'
    const tree = (disabled: boolean) => <>
      <p id="held">Góc hiện tại được giữ nguyên.</p>
      <Button disabled={disabled} aria-describedby="held" disabledReason={reason} onClick={click}>Góc sau</Button>
      <Button aria-disabled="true" disabledReason={reason} onClick={click}>Góc trước</Button>
    </>
    const { rerender } = render(tree(true))
    const disabled = screen.getByRole('button', { name: 'Góc sau', description: 'Góc hiện tại được giữ nguyên. ' + reason })
    expect(disabled.matches(':disabled')).toBe(true)
    expect(screen.getAllByText(reason)).toHaveLength(2)
    await user.tab()
    const held = screen.getByRole('button', { name: 'Góc trước', description: reason })
    expect(document.activeElement).toBe(held)
    await user.keyboard('{Enter}')
    fireEvent.click(disabled)
    expect(click).not.toHaveBeenCalled()
    rerender(tree(false))
    expect(screen.getByRole('button', { name: 'Góc sau', description: 'Góc hiện tại được giữ nguyên.' })).toBe(disabled)
    await user.click(disabled)
    expect(click).toHaveBeenCalledOnce()
  })

  it('keeps browser link semantics and strips an unavailable link destination', async () => {
    const user = userEvent.setup()
    const link = vi.fn()
    const { rerender } = render(<ButtonLink variant="text" href="#projects"
      onClick={event => { event.preventDefault(); link() }}>Xem dự án</ButtonLink>)
    const target = screen.getByRole('link', { name: 'Xem dự án' })
    expect(target.getAttribute('href')).toBe('#projects')
    expect(target.getAttribute('data-variant')).toBe('text')
    await user.tab()
    await user.keyboard('{Enter}')
    expect(link).toHaveBeenCalledOnce()
    rerender(<ButtonLink href="#projects" aria-disabled disabledReason="Chưa mở được mục này." onClick={link}>
      Xem dự án
    </ButtonLink>)
    const missing = screen.getByRole('link', { name: 'Xem dự án', description: 'Chưa mở được mục này.' })
    expect(missing.hasAttribute('href')).toBe(false)
    fireEvent.click(missing)
    expect(link).toHaveBeenCalledOnce()
  })

  it('draws each control with a non-focusable, single-stroke glyph', () => {
    const names: IconName[] = ['back', 'next', 'up', 'retry', 'menu', 'close', 'pause', 'play', 'settings']
    const { container } = render(<>{names.map(icon => <Icon key={icon} icon={icon} />)}</>)
    expect(container.querySelectorAll('svg[aria-hidden=true][focusable=false][stroke=currentColor][fill=none] > path'))
      .toHaveLength(names.length)
    expect(screen.queryByRole('img')).toBeNull()
  })
})

function SettingsSample() {
  const { preferences, setTheme, setLocale } = usePreferences()
  return <section className="foundationRoot" lang={preferences.locale} data-theme={preferences.theme}>
    <ChoiceGroup name="theme" title="Giao diện" options={[['light', 'Giao diện sáng'], ['dark', 'Giao diện tối']]}
      value={preferences.theme} onSelect={setTheme} />
    <ChoiceGroup name="locale" title="Ngôn ngữ" options={[['vi', 'Tiếng Việt'], ['en', 'English']]}
      value={preferences.locale} onSelect={setLocale} />
  </section>
}

describe('preference groups', () => {
  it('changes real preferences with native radio keys and leaves the host document alone', async () => {
    const user = userEvent.setup()
    const hostTheme = document.documentElement.getAttribute('data-theme')
    const { container } = render(<PreferencesProvider><SettingsSample /></PreferencesProvider>)
    const root = container.querySelector('.foundationRoot')!
    const first = screen.getByRole('radio', { name: 'Giao diện sáng', checked: true })
    const english = screen.getByRole('radio', { name: 'English' })
    expect(screen.getByText('English').lang).toBe('en')
    expect(screen.getByText('Tiếng Việt').lang).toBe('vi')
    await user.tab()
    expect(document.activeElement).toBe(first)
    await user.keyboard('{ArrowRight}')
    expect(document.activeElement).toBe(screen.getByRole('radio', { name: 'Giao diện tối', checked: true }))
    expect(root.getAttribute('data-theme')).toBe('dark')
    await user.click(english)
    expect(root.getAttribute('lang')).toBe('en')
    expect(root.getAttribute('data-theme')).toBe('dark')
    expect(document.documentElement.getAttribute('data-theme')).toBe(hostTheme)
  })

  it('describes every radio, even with a non-focusable group, and preserves surrounding status IDs', async () => {
    const user = userEvent.setup()
    const select = vi.fn()
    render(<>
      <ChoiceGroup title="Mức chi tiết" name="quality" options={[['full', 'Đầy đủ'], ['low', 'Nhẹ']]}
        disabled description="active-level" hint="Không đổi chuyển động." disabledReason="Chờ mở lại mẫu."
        value="full" onSelect={select} />
      <p id="active-level">Đang dùng: Đầy đủ.</p>
      <Button>Đóng</Button>
    </>)
    const group = screen.getByRole('group', { name: 'Mức chi tiết' })
    for (const name of ['Đầy đủ', 'Nhẹ']) {
      const input = within(group).getByRole('radio',
        { name, description: 'Đang dùng: Đầy đủ. Không đổi chuyển động. Chờ mở lại mẫu.' })
      expect(input.matches(':disabled')).toBe(true)
      await user.click(input)
    }
    expect(within(group).getByText('Chờ mở lại mẫu.').hasAttribute('hidden')).toBe(false)
    await user.tab()
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Đóng' }))
    expect(select).not.toHaveBeenCalled()
  })
})

const ready: MenuProps['state'] = {
  loadPhase: 'ready', cameraProgress: .34, paused: false, hold: false, pendingQuality: null, journey: null,
}
const contents = [
  { id: 'vixie', label: 'Vixie', target: 'vixie-mobile', current: true, lang: 'en' },
  { id: 'contact', label: 'Liên hệ', target: 'contact' },
]
type DisclosureProps = Partial<Pick<MenuProps, 'items' | 'state' | 'views' | 'onView' | 'locale'>>
function Disclosure({ items = contents, state = ready, views, onView = () => {}, locale = 'vi' }: DisclosureProps) {
  const triggerRef = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(true)
  const t = copy[locale]
  return <>
    <Button ref={triggerRef} aria-expanded={open} aria-controls="study-menu"
      icon={open ? 'close' : 'menu'} onClick={() => setOpen(!open)}>{open ? t.close : t.open}</Button>
    <Menu open={open} onClose={() => setOpen(false)} triggerRef={triggerRef} locale={locale}
      state={state} items={items} views={views} onView={onView} />
    <article id="vixie-mobile" /><section id="contact" />
  </>
}

function showMap() {
  fireEvent.click(screen.getByRole('button', { name: 'Bản đồ' }))
  return screen.getByRole('group', { name: 'Bản đồ' })
}

describe('disclosure and journey map', () => {
  it('opens only one list, restores focus on Escape and starts the next visit in Contents', async () => {
    const user = userEvent.setup()
    render(<Disclosure />)
    const group = screen.getByRole('navigation', { name: 'Nội dung' })
    const link = within(group).getByRole('link', { name: 'Vixie', current: 'location' })
    expect(link.getAttribute('href')).toBe('#vixie-mobile')
    const map = screen.getByRole('button', { name: 'Bản đồ', pressed: false })
    map.focus()
    await user.keyboard('{Enter}')
    expect(screen.queryByRole('navigation')).toBeNull()
    expect(screen.queryByRole('link')).toBeNull()
    expect(document.activeElement).toBe(map)
    const choices = within(screen.getByRole('group', { name: 'Bản đồ' })).getAllByRole('button')
    expect(choices.map(c => c.dataset.mapView)).toEqual(['0', '0.34', '0.68', '1'])
    expect(choices[1].getAttribute('aria-current')).toBe('location')
    expect(choices[1].getAttribute('aria-pressed')).toBe('true')
    await user.tab()
    expect(document.activeElement).toBe(choices[0])
    await user.keyboard('{Escape}')
    const trigger = screen.getByRole('button', { name: 'Mở menu', expanded: false })
    expect(document.activeElement).toBe(trigger)
    expect(screen.getByTestId('study-menu').hidden).toBe(true)
    expect(screen.queryByRole('group')).toBeNull()
    await user.keyboard('[Space]')
    expect(screen.getByRole('navigation', { name: 'Nội dung' })).toBeTruthy()
    expect(screen.getByRole('button', { name: 'Nội dung', pressed: true })).toBeTruthy()
  })

  it('renders zero, one or partial destinations in order, never an empty or external fragment', () => {
    const { rerender } = render(<Disclosure items={[]} locale="en" />)
    expect(screen.getByText('This destination is unavailable. Use the main links to continue.')).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
    rerender(<Disclosure items={contents.slice(0, 1)} />)
    const link = screen.getByRole('link', { name: 'Vixie' })
    rerender(<Disclosure items={[
      contents[0], { id: 'missing', label: 'Mục chưa có', target: null },
      { id: 'empty', label: 'Mục trống', target: ' ' },
      { id: 'hash', label: 'Thiếu mã', target: '#' },
      { id: 'external', label: 'Đường dẫn ngoài', target: 'https://example.invalid' }, contents[1],
    ]} />)
    const row = screen.getByText('Mục chưa có').closest('p')!
    expect(row.textContent).toContain('Mục này chưa mở được. Xem các liên kết chính để tiếp tục.')
    expect(screen.getAllByText(copy.vi.unavailable)).toHaveLength(4)
    expect(screen.getAllByRole('link')[0]).toBe(link)
    expect(screen.getAllByRole('link').map(item => item.getAttribute('href'))).toEqual(['#vixie-mobile', '#contact'])
    rerender(<Disclosure views={[]} />)
    expect(within(showMap()).getByText(copy.vi.unavailable)).toBeTruthy()
    expect(screen.queryByRole('link')).toBeNull()
  })

  it('advertises scroll only for measured overflow and disconnects on switch and close', () => {
    const disconnect = vi.fn()
    let measure: () => void
    vi.stubGlobal('ResizeObserver', class {
      constructor(callback: () => void) { measure = callback }
      observe() {}
      disconnect = disconnect
    })
    render(<Disclosure />)
    const port = screen.getByRole('navigation')
    let height = 180
    Object.defineProperties(port, {
      clientHeight: { value: 180 }, scrollHeight: { get: () => height },
    })
    act(() => measure())
    expect(screen.queryByText(copy.vi.scroll)).toBeNull()
    height = 390
    act(() => measure())
    expect(port.tabIndex).toBe(0)
    expect(port.getAttribute('aria-describedby')).toBe(screen.getByText(copy.vi.scroll).id)
    height = 180
    act(() => measure())
    expect(port.hasAttribute('tabindex')).toBe(false)
    expect(port.hasAttribute('aria-describedby')).toBe(false)
    const map = showMap()
    expect(disconnect).toHaveBeenCalledOnce()
    fireEvent.keyDown(map, { key: 'Escape' })
    expect(disconnect).toHaveBeenCalledTimes(2)
  })

  it.each([
    [{ paused: true }, copy.vi.menuPaused],
    [{ loadPhase: 'transfer' }, copy.vi.menuLoading],
    [{ loadPhase: 'error' }, copy.vi.menuError],
    [{ hold: true }, copy.vi.menuHold],
  ] as const)('explains a locked view without disabling the contents list: %o', (patch, reason) => {
    const onView = vi.fn()
    render(<Disclosure state={{ ...ready, ...patch }} onView={onView} />)
    const map = showMap()
    const buttons = within(map).getAllByRole('button', { description: reason })
    expect(buttons).toHaveLength(4)
    expect(within(map).getByText(reason)).toBeTruthy()
    for (const button of buttons) {
      expect(button.matches(':disabled')).toBe(true)
      fireEvent.click(button)
    }
    expect(onView).not.toHaveBeenCalled()
    fireEvent.click(screen.getByRole('button', { name: 'Nội dung' }))
    expect(screen.getAllByRole('link')).toHaveLength(2)
  })

  it('shows true intermediate position without claiming a stop is selected', () => {
    render(<Disclosure state={{ ...ready, cameraProgress: .41 }} />)
    const map = showMap()
    expect(within(map).getByText('Đang xem: 41%')).toBeTruthy()
    expect(within(map).queryByRole('button', { pressed: true })).toBeNull()
    expect(within(map).queryByRole('button', { current: 'location' })).toBeNull()
  })

  it.each(['pointer', 'Space'])('accepts a fresh assistive click after a %s press ended while blocked', kind => {
    const journey = {
      section: 'lab', status: 'waiting', blocked: true, direction: 1, busy: false, loading: null, warningIds: [],
    } as const
    const state = { ...ready, journey, cameraProgress: .2 }
    const onView = vi.fn()
    const { rerender } = render(<Disclosure state={state} onView={onView} />)
    const stop = within(showMap()).getAllByRole('button')[2]
    stop.focus()
    if (kind === 'pointer') {
      fireEvent.pointerDown(stop)
      fireEvent.pointerUp(stop)
    } else {
      fireEvent.keyDown(stop, { key: ' ' })
      fireEvent.keyUp(stop, { key: ' ' })
    }
    // A complete click occurred while still unavailable. It must not leave
    // a held press behind for a later activation with no preceding keydown.
    fireEvent.click(stop, { detail: kind === 'pointer' ? 1 : 0 })
    expect(onView).not.toHaveBeenCalled()
    rerender(<Disclosure state={{ ...state, journey: { ...journey, status: 'available', blocked: false } }}
      onView={onView} />)
    expect(document.activeElement).toBe(stop)
    expect(stop.getAttribute('aria-disabled')).not.toBe('true')
    fireEvent.click(stop, { detail: 0 })
    expect(onView).toHaveBeenCalledExactlyOnceWith(.5)
  })

  it.each(['pointer', 'Space'])('retains the journey guard while %s is held across readiness', kind => {
    const journey = {
      section: 'lab', status: 'waiting', blocked: true, direction: 1, busy: false, loading: null, warningIds: [],
    } as const
    const state = { ...ready, journey, cameraProgress: .2 }
    const onView = vi.fn()
    const { rerender } = render(<Disclosure state={state} onView={onView} />)
    const map = showMap()
    const stops = within(map).getAllByRole('button')
    expect(stops.map(c => c.dataset.mapView)).toEqual(['0', '0.2', '0.5', '0.8', '1'])
    expect(within(map).getByText(copy.vi.menuWaiting)).toBeTruthy()
    expect(stops[2].getAttribute('aria-disabled')).toBe('true')
    fireEvent.click(stops[0])
    expect(onView).toHaveBeenCalledWith(0)
    onView.mockClear()
    stops[2].focus()
    if (kind === 'pointer') fireEvent.pointerDown(stops[2])
    else fireEvent.keyDown(stops[2], { key: ' ' })
    rerender(<Disclosure state={{ ...state, journey: { ...journey, status: 'available', blocked: false } }}
      onView={onView} />)
    expect(document.activeElement).toBe(stops[2])
    if (kind === 'pointer') fireEvent.pointerUp(stops[2])
    else fireEvent.keyUp(stops[2], { key: ' ' })
    fireEvent.click(stops[2])
    expect(onView).not.toHaveBeenCalled()
    fireEvent.keyDown(stops[2], { key: 'Enter' })
    fireEvent.click(stops[2])
    expect(onView).toHaveBeenCalledExactlyOnceWith(.5)
  })
})

describe('reading and media', () => {
  it.each(['book', 'panel', 'plain'] as const)('uses one %s frame without replacing the reading target', variant => {
    render(<ReadingFrame as="article" id="vixie-mobile" variant={variant} aria-label="Vixie">
      <p>Bên vách núi, ánh sáng đổi nhẹ khi người lữ hành bước tới.</p>
      <a href="#contact">Liên hệ</a>
    </ReadingFrame>)
    const article = screen.getByRole('article', { name: 'Vixie' })
    expect(article.id).toBe('vixie-mobile')
    expect(article.dataset.variant).toBe(variant)
    expect(article.querySelector('.readingFrame')).toBeNull()
    expect(within(article).getByRole('link', { name: 'Liên hệ' })).toBeTruthy()
  })

  it('can replace caption and image together without resetting a failed URL on locale change', () => {
    const media = (src: string | null, locale: 'vi' | 'en' = 'vi') => <ImageFrame variant="project" locale={locale}
      src={src} width={840} height={525} alt="Vixie" caption="Vixie"
      fallbackText={locale === 'vi' ? 'Không có ảnh.' : 'Image unavailable.'} />
    const { rerender } = render(media(null))
    const frame = screen.getByRole('figure')
    expect(screen.getByText('Không có ảnh.').dataset.state).toBe('missing')
    expect(frame.querySelector('figcaption')).toBeNull()
    rerender(media('/one.png'))
    const first = screen.getByRole('img')
    expect(frame.querySelector('figcaption')?.textContent).toBe('Vixie')
    fireEvent.error(first)
    expect(screen.getByText('Không có ảnh.').dataset.state).toBe('error')
    rerender(media('/one.png', 'en'))
    expect(screen.getByText('Image unavailable.').dataset.state).toBe('error')
    expect(frame.querySelector('img, figcaption')).toBeNull()
    rerender(media('/two.png', 'en'))
    fireEvent.load(screen.getByRole('img'))
    fireEvent.error(first)
    expect(frame.querySelector('[data-state="ready"]')).not.toBeNull()
    expect(frame.querySelectorAll('figcaption')).toHaveLength(1)
    expect(screen.queryByText('Image unavailable.')).toBeNull()
  })

  it.each(['project', 'portrait'] as const)('reserves the %s ratio and preserves the caption on error and replacement', variant => {
    const media = (src: string | null) => <ImageFrame variant={variant} locale="vi" src={src}
      width={840} height={525} alt="Ảnh minh họa" caption={<a href="#contact">Liên hệ</a>} />
    const { rerender } = render(media(null))
    const caption = screen.getByRole('link')
    const fallback = variant === 'project' ? copy.vi.missingImage : copy.vi.missingPortrait
    expect(screen.getByText(fallback).dataset.state).toBe('missing')
    expect(screen.queryByRole('img')).toBeNull()
    rerender(media('/first.png'))
    const initial = screen.getByRole('img', { name: 'Ảnh minh họa' })
    expect(initial.getAttribute('width')).toBe('840')
    expect(initial.getAttribute('height')).toBe('525')
    expect(initial.parentElement?.style.aspectRatio).toBe('840 / 525')
    expect(initial.parentElement?.getAttribute('aria-busy')).toBe('true')
    caption.focus()
    fireEvent.error(initial)
    expect(screen.queryByRole('img')).toBeNull()
    expect(screen.getByText(fallback).dataset.state).toBe('error')
    expect(document.activeElement).toBe(caption)
    rerender(media('/next.png'))
    const next = screen.getByRole('img')
    fireEvent.load(next)
    fireEvent.error(initial)
    expect(screen.getByRole('img')).toBe(next)
    expect(next.parentElement?.getAttribute('aria-busy')).toBe('false')
    expect(next.parentElement?.dataset.state).toBe('ready')
    expect(screen.getByRole('figure').dataset.variant).toBe(variant)
    expect(document.activeElement).toBe(caption)
  })
})
