import path from 'node:path'
import { existsSync } from 'node:fs'
import { fileURLToPath } from 'node:url'

export const appRoot = fileURLToPath(new URL('../', import.meta.url))
// New runs belong to the active batch. Historical receipts remain immutable.
export const evidenceBatch = '01-06'

// Keep sources and receipts in the same planning checkout. Never silently
// create an empty sibling if a developer opens the app on its own.
export function findPlanningRoot(root = appRoot) {
  for (const name of ['portfolio-planning', '.planning']) {
    const directory = path.resolve(root, '..', name)
    if (!existsSync(directory)) continue
    if (!existsSync(path.join(directory, 'sketches', 'resources'))) {
      throw new Error(`Missing sketches/resources in ${name}; refusing to use another checkout`)
    }
    return directory
  }
  throw new Error('Missing sibling portfolio-planning or .planning with sketches/resources')
}

export function evidenceRoot() {
  return path.join(findPlanningRoot(), 'phases', '01-h-thi-t-k-i-n-nh-v-n-n-ch-y-3d', 'evidence')
}

export function browserPath(requested = process.env.CHROME_PATH) {
  if (requested) return requested
  return [
    'C:/Program Files/Google/Chrome/Application/chrome.exe',
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
  ].find(file => existsSync(file))
}
