import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { readdir, lstat } from 'node:fs/promises'
import path from 'node:path'
import { execFileSync } from 'node:child_process'
import { appRoot } from './foundation-paths.mjs'

async function hashInputs(files) {
  const hash = createHash('sha256')
  async function add(file) {
    const localPath = path.join(appRoot, file)
    const info = await lstat(localPath)
    if (info.isSymbolicLink()) { hash.update('skipped link:' + file + '\0'); return }
    if (info.isDirectory()) {
      for (const name of (await readdir(localPath)).sort()) await add(path.join(file, name))
    } else {
      hash.update(`${file.replaceAll('\\', '/')}\0${info.size}\0`)
      for await (const chunk of createReadStream(localPath)) hash.update(chunk)
    }
  }
  for (const file of files) await add(file)
  return hash.digest('hex')
}

export const previewIdentity = () => hashInputs(['dist-foundation'])

export async function sourceIdentity({ release = false } = {}) {
  const scripts = (await readdir(path.join(appRoot, 'scripts'))).filter(name => name.startsWith('foundation-')).sort()
  const inputs = release
    ? ['src', 'public', 'index.html', 'a02.html', 'vite.config.ts', 'vite.a02.config.ts']
    : ['src/foundation', 'public/foundation', 'tools/foundation', 'tests/foundation', 'tests/setup.ts', 'tests/mocks/emailjs.ts', 'foundation.html', 'vite.foundation.config.ts']
  return hashInputs([...inputs, 'package.json', 'package-lock.json', ...scripts.map(name => `scripts/${name}`)])
}

export function gitIdentity() {
  const git = args => execFileSync('git', ['--no-optional-locks', ...args], { cwd: appRoot, windowsHide: true, timeout: 12000, encoding: 'utf8' }).trimEnd()
  return { head: git(['rev-parse', 'HEAD']), dirty: git(['status', '--short', '--untracked-files=all']) }
}
