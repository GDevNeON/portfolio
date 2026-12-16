import { cp, lstat } from 'node:fs/promises'
import path from 'node:path'
import type { Plugin, ResolvedConfig } from 'vite'

// Review originals, studies and proposals are for the local foundation entry.
// Copy in the build only: Vite still handles public URLs in dev and in HTML.
export async function copyReleasePublic(publicDir: string, outputDir: string) {
  const review = path.resolve(publicDir, 'foundation/review')
  const destination = path.resolve(outputDir, 'foundation/review')
  try {
    await lstat(destination)
    throw new Error('Private review assets already exist in this release output')
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
  }
  await cp(publicDir, outputDir, {
    recursive: true, force: false,
    filter: async (source, target) => {
      if (path.resolve(source).toLowerCase() === review.toLowerCase()) return false
      const stat = await lstat(source)
      if (!stat.isFile() && !stat.isDirectory()) return false
      try {
        const existing = await lstat(target)
        if (!stat.isDirectory() || !existing.isDirectory()) {
          throw new Error(`Refusing to overwrite release output: ${target}`)
        }
      } catch (error) {
        if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error
      }
      return true
    },
  })
}

export function excludeReviewAssets(): Plugin {
  let config: ResolvedConfig
  return {
    name: 'portfolio:exclude-private-review-assets',
    apply: 'build',
    config: () => ({ build: { copyPublicDir: false } }),
    configResolved(resolved) { config = resolved },
    async writeBundle(options) {
      if (config.publicDir && options.dir) {
        await copyReleasePublic(config.publicDir, path.resolve(config.root, options.dir))
      }
    },
  }
}
