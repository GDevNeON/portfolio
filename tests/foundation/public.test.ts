// @vitest-environment node
import { expect, it } from 'vitest'
import { access, mkdir, mkdtemp, readFile, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import { copyReleasePublic } from '../../scripts/foundation-public'

it('keeps review media and directory links out of legacy builds, retaining ordinary files', async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), 'foundation-release-'))
  const source = path.join(root, 'public')
  const output = path.join(root, 'dist')
  const original = path.join(source, 'foundation/review/sources')
  try {
    await mkdir(original, { recursive: true })
    await writeFile(path.join(original, 'private.jpg'), 'private')
    await mkdir(path.join(source, 'foundation/review-notes'))
    await writeFile(path.join(source, 'foundation/review-notes/keep.txt'), 'notes')
    await writeFile(path.join(source, 'neon-icon.png'), 'icon')
    await symlink(original, path.join(source, 'alias'), 'junction')
    await mkdir(output)
    await writeFile(path.join(output, 'index.html'), 'built')
    await copyReleasePublic(source, output)
    expect(await readFile(path.join(output, 'index.html'), 'utf8')).toBe('built')
    await expect(copyReleasePublic(source, output)).rejects.toThrow('Refusing to overwrite')
    expect(await readFile(path.join(output, 'neon-icon.png'), 'utf8')).toBe('icon')
    expect(await readFile(path.join(output, 'foundation/review-notes/keep.txt'), 'utf8')).toBe('notes')
    await expect(access(path.join(output, 'alias'))).rejects.toMatchObject({ code: 'ENOENT' })
    await expect(access(path.join(output, 'foundation/review'))).rejects.toMatchObject({ code: 'ENOENT' })
    await mkdir(path.join(output, 'foundation/review'))
    await expect(copyReleasePublic(source, output)).rejects.toThrow('Private review assets')
  } finally {
    const resolved = await realpath(root)
    expect(path.dirname(resolved)).toBe(await realpath(os.tmpdir()))
    expect(path.basename(resolved)).toBe(path.basename(root))
    await rm(resolved, { recursive: true, force: true })
  }
})
