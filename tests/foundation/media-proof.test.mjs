// @vitest-environment node
import { expect, it } from 'vitest'
import { assertClip } from '../../scripts/foundation-lab-capture.mjs'
import { checkDifference, checkImage } from '../../scripts/foundation-proposal-media.mjs'

it('rejects invisible, empty, changed or incorrectly gamma-converted media even when dimensions look right', () => {
  const expected = { path: '/fixture.png', sha256: 'a'.repeat(64), bytes: 8192, width: 1440, height: 810, luma: { stdDev: 51.56 } }
  const actual = { ...expected, opaque: 1, stdDev: 51.56358 }
  expect(() => checkImage(actual, expected)).not.toThrow()
  for (const changes of [
    { sha256: 'b'.repeat(64) }, { width: 1441 }, { bytes: 8191 }, { opaque: 0 }, { stdDev: 0 }, { stdDev: 33.586 },
  ]) expect(() => checkImage({ ...actual, ...changes }, expected)).toThrow()
})

it('rejects remote-only or full-frame changes and inconsistent pixel metadata', () => {
  const expected = { changedPixels: 4000, changedPixelRatio: .004 }
  const actual = { changed: 4000, inside: 3950, changedPixelRatio: .004 }
  expect(() => checkDifference('fixture', actual, expected)).not.toThrow()
  for (const changes of [{ inside: 0 }, { inside: 120 }, { inside: 3600 }, { changed: 3999 }, { changedPixelRatio: .005 }, { changedPixelRatio: .99 }]) {
    expect(() => checkDifference('fixture', { ...actual, ...changes }, expected)).toThrow()
  }
})

it('requires a paused, finite clip with ordered, changing and visible decoded frames', () => {
  const samples = [.05, 1.5, 2.92].map(time => ({ time, range: 150, changedPixels: 800 }))
  const clip = { width: 1296, height: 720, paused: true, duration: 3, samples }
  expect(() => assertClip(clip)).not.toThrow()
  for (const changes of [
    { samples: [] }, { duration: Infinity }, { paused: false }, { samples: samples.toReversed() },
    { samples: samples.map(frame => ({ ...frame, changedPixels: 0 })) },
    { samples: samples.map(frame => ({ ...frame, range: 0 })) },
  ]) expect(() => assertClip({ ...clip, ...changes })).toThrow()
})
