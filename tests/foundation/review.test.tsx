// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react'
import { ReviewBoard } from '../../src/foundation/art/ReviewBoard'
import { artDossiers, getArtDossier } from '../../src/foundation/art/registry'
import { createReviewRecord, exportReviewRecord, importReviewRecord } from '../../src/foundation/art/reviewRecords'
import { fullRegion, panRegion, restoreIssue, selectView, zoomRegion } from '../../src/foundation/art/reviewState'
import { isNormalizedRect } from '../../src/foundation/art/validation'

const cave = getArtDossier('A02')
const reference = getArtDossier('A01')
const board = () => screen.getByTestId('review-board')
const pair = () => screen.getByTestId('compare-pair')
const action = (name: string) => board().querySelector<HTMLButtonElement>('[data-action="' + name + '"]')!
const field = (name: string) => board().querySelector<HTMLInputElement>('[name="' + name + '"]')!
const picture = (role: string) => pair().querySelector<HTMLImageElement>('[data-pane="' + role + '"] img')!
function loaded() {
  fireEvent.load(picture('source'))
  fireEvent.load(picture('comparison'))
}
function edit(name: string, value: string) { fireEvent.change(field(name), { target: { value } }) }
function upload(text: string) {
  const bytes = new TextEncoder().encode(text)
  const file = { size: bytes.byteLength, arrayBuffer: async () => bytes.buffer }
  fireEvent.change(screen.getByTestId('review-import'), { target: { files: [file] } })
}

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
})

describe('normalized crops', () => {
  it('preserves the point under the center and clamps the edges without mutating its input', () => {
    const box = zoomRegion(fullRegion, 2)
    expect(box).toEqual({ x: .25, y: .25, width: .5, height: .5 })
    expect(panRegion(box, 2, -2)).toEqual({ ...box, x: .5, y: 0 })
    expect(zoomRegion(box, .5)).toEqual(fullRegion)
    expect(zoomRegion(box, Infinity)).toBe(box)
    expect(box.x).toBe(.25)
  })

  it('frames both rectangles when opening Addition, without reframing a deliberately saved crop', () => {
    for (const dossier of artDossiers) {
      const view = dossier.views.find(v => v.kind === 'addition')!
      const feature = dossier.extensionProposals.find(p => p.kind === 'feature')!
      const { region, proposalId } = selectView(dossier, view)
      expect(proposalId).toBe(feature.id)
      expect(isNormalizedRect(region)).toBe(true)
      for (const box of [view.sourceCrop, feature.region]) {
        expect(region.x).toBeLessThanOrEqual(box.x)
        expect(region.y).toBeLessThanOrEqual(box.y)
        expect(region.x + region.width + 1e-9).toBeGreaterThanOrEqual(box.x + box.width)
        expect(region.y + region.height + 1e-9).toBeGreaterThanOrEqual(box.y + box.height)
      }
      const manual = { x: .23, y: .25, width: .5, height: .5 }
      const issue = { ...dossier.reviewIssues[0], viewId: view.id, proposalId, region: manual }
      expect(restoreIssue(issue).region).toEqual(manual)
    }
  })

  it('never rounds a high-precision imported edge beyond one or changes the saved note', () => {
    for (const region of [
      { x: .7654326, y: .05, width: .2345674, height: .05 },
      { x: .05, y: .7654326, width: .05, height: .2345674 },
      { x: 0, y: 0, width: .5000002, height: .5000002 },
    ]) {
      const draft = createReviewRecord(cave)
      draft.issue.region = region
      const copy = importReviewRecord(exportReviewRecord(draft, cave), cave)
      const crop = panRegion(restoreIssue(copy.issue).region, 1, 1)
      expect(isNormalizedRect(crop)).toBe(true)
      expect(() => exportReviewRecord({ ...copy, issue: { ...copy.issue, region: crop } }, cave)).not.toThrow()
      expect(copy.issue.region).toEqual(region)
    }
  })
})

describe('review board', () => {
  it('starts overall; both intrinsic windows receive the same crop and keyboard reset preserves focus', () => {
    render(<ReviewBoard dossier={cave} />)
    expect(board()).toHaveAttribute('data-view-kind', 'overall')
    expect(picture('source').getAttribute('src')).toContain('crystal-salt-cave.jpg')
    expect(picture('comparison').getAttribute('src')).toContain('/A02/wide.png')
    expect(action('zoom-in')).toBeDisabled()
    fireEvent.load(picture('source'))
    expect(action('zoom-in')).toBeDisabled()
    fireEvent.load(picture('comparison'))
    pair().focus()
    fireEvent.keyDown(pair(), { key: '+', ctrlKey: true })
    expect(pair()).toHaveAttribute('data-region', '0,0,1,1')
    fireEvent.keyDown(pair(), { key: '+' })
    for (const pane of ['source', 'comparison']) {
      const img = picture(pane)
      expect(img.parentElement).toHaveAttribute('data-region', '0.25,0.25,0.5,0.5')
      expect(img.style.width).toBe('200%')
      expect(img.style.left).toBe('-50%')
    }
    expect(picture('source').parentElement?.style.aspectRatio).not.toBe(picture('comparison').parentElement?.style.aspectRatio)
    fireEvent.keyDown(pair(), { key: 'ArrowRight' })
    expect(pair()).toHaveAttribute('data-region', '0.35,0.25,0.5,0.5')
    fireEvent.keyDown(pair(), { key: 'Home' })
    expect(pair()).toHaveAttribute('data-region', '0,0,1,1')
    expect(pair()).toHaveFocus()
  })

  it('waits for decoding, ignores a detached image and does not attach to two absent photos', async () => {
    render(<ReviewBoard dossier={cave} />)
    let ready!: () => void
    const pending = new Promise<void>(resolve => { ready = resolve })
    const previous = picture('comparison')
    previous.decode = () => pending
    expect(action('use-region')).toBeDisabled()
    fireEvent.load(previous)
    fireEvent.load(picture('source'))
    expect(action('zoom-in')).toBeDisabled()
    expect(action('use-region')).toBeEnabled()
    fireEvent.click(screen.getAllByRole('tab')[1])
    await act(async () => ready())
    expect(action('zoom-in')).toBeDisabled()
    fireEvent.error(picture('source'))
    const bad = picture('comparison')
    bad.decode = () => Promise.reject(new Error('decode failed'))
    await act(async () => { fireEvent.load(bad) })
    expect(action('use-region')).toBeDisabled()
    expect(action('use-region')).toHaveAccessibleDescription('Chưa có ảnh để gắn vùng.')
  })

  it('keeps the note pinned while browsing, with roving tab focus and separate before and after frames', () => {
    render(<ReviewBoard dossier={cave} />)
    const tabs = screen.getAllByRole('tab')
    tabs[0].focus()
    fireEvent.keyDown(tabs[0], { key: 'ArrowRight' })
    expect(tabs[1]).toHaveFocus()
    expect(picture('comparison').src).toContain('/side.png')
    fireEvent.keyDown(tabs[1], { key: 'End' })
    expect(tabs[2]).toHaveFocus()
    expect(tabs[2]).toHaveAttribute('aria-selected', 'true')
    expect(picture('comparison').src).toContain('addition-on.png')
    fireEvent.click(action('before'))
    expect(picture('comparison').src).toContain('addition-off.png')
    expect(screen.getByTestId('review-target')).toHaveTextContent('Tổng thể · Khung ngang')
    expect(screen.getByTestId('review-target')).toHaveAttribute('data-proposal-id', 'A02-wide')
    fireEvent.click(action('after'))
    expect(picture('comparison').src).toContain('addition-on.png')
    loaded()
    fireEvent.click(action('use-region'))
    expect(screen.getByTestId('review-target')).toHaveTextContent('Phần bổ sung · Chi tiết mới')
    expect(screen.getByTestId('review-target')).toHaveAttribute('data-proposal-id', 'A02-feature')
    expect(field('width').value).toBe('0.43')
    expect(Number(field('y').value) + Number(field('height').value)).toBeCloseTo(.906)
  })

  it.each([['zero', '0'], ['one', '1'], ['many', '3']] as const)('labels simulation %s without writing any actual render', (fixture, count) => {
    render(<ReviewBoard dossier={cave} fixture={fixture} />)
    expect(board()).toHaveAttribute('data-render-count', count)
    expect(screen.getByTestId('simulation-label')).toHaveTextContent('Mô phỏng')
    if (fixture === 'zero') expect(picture('comparison')).toBeNull()
    else expect(picture('comparison').src).toContain('/foundation/review/lab/')
    expect(cave.views.every(view => !view.render)).toBe(true)
  })

  it.each(['missing', 'corrupt'] as const)('retains source and checklist when the other pane is %s', fixture => {
    render(<ReviewBoard dossier={cave} fixture={fixture} />)
    fireEvent.load(picture('source'))
    if (fixture === 'corrupt') fireEvent.error(picture('comparison'))
    expect(screen.getByTestId('compare-pair-reason')).toHaveTextContent('Cần đủ hai ảnh')
    expect(action('zoom-in')).toBeDisabled()
    fireEvent.keyDown(pair(), { key: '+' })
    expect(pair()).toHaveAttribute('data-region', '0,0,1,1')
    expect(picture('source')).toBeInTheDocument()
    expect(screen.getByText(cave.checklist[0])).toBeInTheDocument()
  })

  it.each([null, 'missing', 'corrupt', 'zero', 'one'] as const)('attaches and restores the actual surviving image: %s', fixture => {
    render(<ReviewBoard dossier={cave} fixture={fixture} />)
    fireEvent.load(picture('source'))
    const tabs = screen.getAllByRole('tab')
    fireEvent.click(tabs[1])
    if (fixture === null) {
      edit('proposalId', '')
      expect(screen.getByText(/Để đối chiếu, chọn một đề xuất/)).toBeInTheDocument()
    }
    if (fixture === 'corrupt') fireEvent.error(picture('comparison'))
    expect(action('zoom-in')).toBeDisabled()
    expect(action('reset')).toBeDisabled()
    expect(action('use-region')).toBeEnabled()
    fireEvent.click(action('use-region'))
    const saved = ['x', 'y', 'width', 'height'].map(key => field(key).value).join(',')
    expect(saved).toBe('0.32,0.1,0.33,0.43')
    expect(picture('source').parentElement).toHaveAttribute('data-region', saved)
    fireEvent.click(tabs[0])
    expect(picture('source')).toHaveStyle({ width: '100%' })
    // jsdom has no scrolling layout. Verify the request on this node only;
    // the browser suite measures focus and the real crop after scrolling.
    const scroll = vi.fn()
    pair().scrollIntoView = scroll
    fireEvent.click(action('show-region'))
    expect(scroll).toHaveBeenCalledWith({ block: 'start' })
    expect(pair()).toHaveFocus()
    expect(picture('source').parentElement).toHaveAttribute('data-region', saved)
    expect(picture('source').style.width).not.toBe('100%')
  })

  it('never makes an unsafe URL clickable and explains invalid or empty input', () => {
    render(<ReviewBoard dossier={cave} fixture="long-url" />)
    expect(board().querySelector<HTMLAnchorElement>('.reviewUrl')?.href.length).toBeGreaterThan(1000)
    expect(board().querySelector('.reviewUrl')).toHaveTextContent('Mở nguồn · example.invalid')
    expect(board().querySelector('.reviewUrl')?.textContent?.length).toBeLessThan(60)
    edit('sourceUrl', 'javascript:alert(1)')
    expect(board().querySelector('.reviewUrl')).toBeNull()
    expect(action('export')).toBeDisabled()
    edit('sourceUrl', '')
    expect(screen.getByText('URL nguồn chưa có')).toBeInTheDocument()
    edit('width', '1')
    expect(action('show-region')).toBeDisabled()
    expect(action('export')).toBeDisabled()
    edit('width', '.5')
    edit('comment', ' ')
    expect(action('export')).toBeDisabled()
    edit('comment', 'Chi tiết góc trái.')
    expect(action('export')).toBeEnabled()
  })

  it('exports exact issue and nullable credit fields and leaves approval untouched', async () => {
    let downloaded: Blob | null = null
    const revoke = vi.fn()
    vi.stubGlobal('URL', class extends URL {
      static createObjectURL(blob: Blob) { downloaded = blob; return 'blob:local' }
      static revokeObjectURL = revoke
    })
    vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    render(<ReviewBoard dossier={cave} />)
    loaded()
    fireEvent.click(action('zoom-in'))
    fireEvent.click(action('use-region'))
    edit('title', 'Mô tả mẫu')
    edit('comment', 'Giữ viền xanh, đừng che chân cột.')
    fireEvent.click(action('export'))
    expect(revoke).toHaveBeenCalledWith('blob:local')
    const json = await new Promise<string>((resolve, reject) => {
      const reader = new FileReader()
      reader.onload = () => resolve(String(reader.result))
      reader.onerror = () => reject(reader.error)
      reader.readAsText(downloaded!)
    })
    const record = importReviewRecord(json, cave)
    expect(record.credit).toEqual({ title: 'Mô tả mẫu', creditedArtist: null, sourceUrl: null })
    expect(record.issue).toMatchObject({
      viewId: 'A02-overall', proposalId: 'A02-wide', comment: 'Giữ viền xanh, đừng che chân cột.',
      region: { x: .25, y: .25, width: .5, height: .5 },
    })
    expect(cave.approval.status).toBe('pending')
    expect(cave.credit.title).toBeNull()
  })

  it('restores non-default view/proposal, rejects another scene atomically and supports source-only notes', async () => {
    render(<ReviewBoard dossier={cave} />)
    const draft = createReviewRecord(cave)
    draft.issue.proposalId = 'A02-feature'
    draft.issue.comment = 'Đối chiếu riêng'
    draft.credit.creditedArtist = '  A  '
    upload(exportReviewRecord(draft, cave))
    await screen.findByText(/Đã mở bản nháp/)
    expect(field('creditedArtist').value).toBe('  A  ')
    expect(board()).toHaveAttribute('data-view-kind', 'overall')
    expect(picture('comparison').src).toContain('addition-on.png')
    upload(exportReviewRecord(createReviewRecord(reference), reference))
    await screen.findByText(/Tệp không hợp lệ/)
    expect(field('comment').value).toBe('Đối chiếu riêng')
    draft.issue.proposalId = null
    upload(exportReviewRecord(draft, cave))
    await screen.findByText(/Đã mở bản nháp/)
    expect(picture('comparison')).toBeNull()
    expect(action('zoom-in')).toBeDisabled()
    expect(picture('source').parentElement).toHaveAttribute('data-region',
      Object.values(draft.issue.region).join(','))
    expect(screen.getByTestId('review-target')).toHaveTextContent('Tổng thể · Chỉ xem ảnh gốc')
  })

  it('keeps the local draft on malformed UTF-8 instead of replacing bytes with a different comment', async () => {
    render(<ReviewBoard dossier={cave} />)
    edit('comment', 'Giữ bản nháp')
    const record = createReviewRecord(cave)
    record.issue.comment = '~'
    const bytes = new TextEncoder().encode(exportReviewRecord(record, cave))
    bytes[bytes.indexOf(126)] = 255
    fireEvent.change(screen.getByTestId('review-import'), { target: { files: [
      { size: bytes.byteLength, arrayBuffer: async () => bytes.buffer },
    ] } })
    await screen.findByText(/Tệp không hợp lệ/)
    expect(field('comment').value).toBe('Giữ bản nháp')
  })

  it('does not leak a draft or an angle into a different dossier', () => {
    const { rerender } = render(<ReviewBoard dossier={cave} />)
    edit('title', 'Không chuyển sang hồ sơ khác')
    fireEvent.click(screen.getByRole('tab', { name: 'Chủ thể' }))
    rerender(<ReviewBoard dossier={reference} />)
    expect(board()).toHaveAttribute('data-scene-id', 'A01')
    expect(board()).toHaveAttribute('data-view-kind', 'overall')
    expect(field('title').value).toBe('')
    expect(field('comment').value).toBe(reference.reviewIssues[0].comment)
    expect(picture('source').src).toContain('young-qin-10re.jpg')
  })

  it('loads the material lab and its before/after videos only on request; pause never restarts either clip', async () => {
    const pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {})
    const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue()
    const { rerender } = render(<ReviewBoard dossier={cave} />)
    expect(screen.queryByTestId('lab-pair')).toBeNull()
    fireEvent.click(screen.getByTestId('review-lab').querySelector('summary')!)
    const lab = await screen.findByTestId('lab-pair')
    expect(lab.querySelector('img')?.src).toContain('near-lit.png')
    expect(lab.querySelector('[data-action=zoom-in]')).toHaveAccessibleName('Phóng to · So vật liệu trong phòng thử')
    expect(action('zoom-in')).toHaveAccessibleName('Phóng to')
    fireEvent.click(action('far'))
    expect(lab.querySelector('img')?.src).toContain('far-lit.png')
    expect(board().querySelector('video')).toBeNull()
    fireEvent.click(action('show-clips'))
    const videos = Array.from(board().querySelectorAll('video'))
    expect(videos).toHaveLength(2)
    expect(videos.every(video => !video.autoplay && video.controls)).toBe(true)
    rerender(<ReviewBoard dossier={cave} paused />)
    expect(pause).toHaveBeenCalled()
    rerender(<ReviewBoard dossier={cave} />)
    expect(play).not.toHaveBeenCalled()
  })
})
