// @vitest-environment jsdom
import { afterEach, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ReviewGallery } from '../../src/foundation/art/ReviewGallery'
import { artDossiers } from '../../src/foundation/art/registry'
import { StateCatalog } from '../../src/foundation/preview/StateCatalog'
import { states } from '../../src/foundation/preview/stateFixtures'
import { foundationCopy } from '../../src/foundation/ui/copy'
import { runtimeCopy, loadingCopy, hintCopy } from '../../src/foundation/ui/statusCopy'
import { reviewCopy } from '../../src/foundation/art/reviewCopy'

afterEach(() => {
  cleanup()
  history.replaceState(null, '', '/')
  vi.restoreAllMocks()
})

it('matches both languages across the preview and runtime states', () => {
  for (const table of [states, foundationCopy, runtimeCopy, loadingCopy, hintCopy, reviewCopy]) {
    expect(Object.keys(table.vi).sort()).toEqual(Object.keys(table.en).sort())
  }
  expect(loadingCopy.vi.preparing).toBe('Sắp sẵn sàng, vui lòng chờ thêm một chút')
  expect(runtimeCopy.en.offline.join(' ')).toBe('You’re offline. Loaded content is still available.')
  expect(hintCopy.vi.message).toBe('Cảnh đang chạy chậm; đổi mức chi tiết nếu muốn')
})

for (const locale of ['vi', 'en'] as const) it('isolates simulations in ' + locale, () => {
  const { container } = render(<StateCatalog locale={locale} />)
  for (const key of Object.keys(states[locale])) {
    fireEvent.change(screen.getByRole('combobox'), { target: { value: key } })
    const box = container.querySelector('[data-sample="' + key + '"]')
    expect(box?.textContent?.trim().length).toBeGreaterThan(0)
    expect(box?.textContent).not.toMatch(/TypeError|RangeError|undefined/)
    expect(container.querySelector('canvas, #study-status, #loading-progress')).toBeNull()
  }
})

it('compares real studies without moving the production render slots', () => {
  history.replaceState(null, '', '/?scene=A01')
  const { container } = render(<ReviewGallery requested="A01" />)
  const select = container.querySelector('select[name=reviewScene]')!
  expect(Array.from(select.children, child => child.textContent)).toEqual(artDossiers.map(x => x.sceneId))
  for (const { sceneId, views } of artDossiers) {
    fireEvent.change(container.querySelector('select[name=reviewScene]')!, { target: { value: sceneId } })
    expect(screen.getByTestId('review-board').dataset.sceneId).toBe(sceneId)
    for (const angle of ['front', 'side', 'rear']) {
      fireEvent.click(container.querySelector('[data-study=' + angle + ']')!)
      const pic = screen.getByTestId('study-pair').querySelector('[data-pane=comparison] img')
      expect(pic?.getAttribute('src')).toContain(sceneId + (angle === 'front' ? '' : '-' + angle) + '.png')
    }
    expect(views.every(view => view.render === null && view.clip === null)).toBe(true)
  }
})
