import { existsSync, readdirSync, rmSync, statSync, unlinkSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'

const DEFAULT_KEEP_LIGHT = 12
const DEFAULT_KEEP_HEAVY = 1
const HEAVY_ENTRY_BYTES = 50 * 1024 * 1024

// Generated test reports, coverage, and static preview artifacts (safe to remove anytime).
const NOISE_DIR_NAMES = ['coverage', 'playwright-report', 'test-results', 'blob-report', '.vitest', 'storybook-static']

// Heavy Next.js / Turbopack build & dev caches (removed with `--next` or `--all`).
const NEXT_CACHE_DIR_NAMES = ['.next', '.next-build']

function formatSize(bytes) {
  const mb = bytes / (1024 * 1024)
  if (mb >= 1024) {
    return `${(mb / 1024).toFixed(2)} GB`
  }
  return `${mb.toFixed(1)} MB`
}

function parseIntFlag(args, prefix, fallback) {
  const match = args.find((arg) => arg.startsWith(prefix))
  if (!match) {
    return fallback
  }
  const value = Number(match.slice(prefix.length))
  return Number.isInteger(value) && value >= 0 ? value : fallback
}

function measurePathBytes(targetPath) {
  try {
    const stats = statSync(targetPath)
    if (stats.isFile()) {
      return stats.size
    }
    if (!stats.isDirectory()) {
      return 0
    }
  } catch {
    return 0
  }

  let total = 0
  let entries = []
  try {
    entries = readdirSync(targetPath, { withFileTypes: true })
  } catch {
    return 0
  }

  for (const dirent of entries) {
    const fullPath = join(targetPath, dirent.name)
    if (dirent.isDirectory()) {
      total += measurePathBytes(fullPath)
    } else if (dirent.isFile()) {
      try {
        total += statSync(fullPath).size
      } catch {
        // Ignore transient/inaccessible files (e.g. Windows MAX_PATH entries inside .next).
      }
    }
  }
  return total
}

function getWorkspaceDirs(rootDir) {
  const dirs = [rootDir]
  for (const group of ['apps', 'packages']) {
    const groupPath = join(rootDir, group)
    if (!existsSync(groupPath)) continue
    for (const dirent of readdirSync(groupPath, { withFileTypes: true })) {
      if (dirent.isDirectory()) {
        dirs.push(join(groupPath, dirent.name))
      }
    }
  }
  return dirs
}

function removeTarget(rootDir, targetPath, summary) {
  if (!existsSync(targetPath)) {
    return
  }
  const bytes = measurePathBytes(targetPath)
  const label = relative(rootDir, targetPath).replaceAll('\\', '/') || '.'
  try {
    rmSync(targetPath, { recursive: true, force: true })
    summary.removed.push(label)
    summary.freedBytes += bytes
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    summary.failed.push(`${label} (${reason})`)
  }
}

function getCacheEntryKey(fileName) {
  return fileName.replace(/(-meta\.json|-manifest\.json|\.tar\.zst|\.tar\.gz|\.log)$/, '')
}

function pruneTurboCache(rootDir, args, removeAll) {
  const turboDir = resolve(rootDir, '.turbo')
  const cacheDir = join(turboDir, 'cache')

  if (removeAll) {
    if (!existsSync(turboDir)) {
      console.log('[clean-cache] .turbo does not exist — nothing to remove.')
      return 0
    }
    const bytes = measurePathBytes(turboDir)
    rmSync(turboDir, { recursive: true, force: true })
    console.log(`[clean-cache] Removed entire .turbo directory (freed ${formatSize(bytes)}).`)
    return bytes
  }

  let freedBytes = 0

  // Remove legacy .turbo/swc-cache if present (active Windows SWC cache lives in .turbo/swc).
  const legacySwcCacheDir = join(turboDir, 'swc-cache')
  if (existsSync(legacySwcCacheDir)) {
    const legacyBytes = measurePathBytes(legacySwcCacheDir)
    rmSync(legacySwcCacheDir, { recursive: true, force: true })
    freedBytes += legacyBytes
    console.log(`[clean-cache] Removed legacy .turbo/swc-cache (freed ${formatSize(legacyBytes)}).`)
  }

  if (!existsSync(cacheDir)) {
    console.log('[clean-cache] .turbo/cache does not exist — nothing to prune.')
    return freedBytes
  }

  const keepLight = parseIntFlag(args, '--keep=', DEFAULT_KEEP_LIGHT)
  const keepHeavy = parseIntFlag(args, '--keep-heavy=', DEFAULT_KEEP_HEAVY)

  /** @type {Map<string, { files: string[]; totalSize: number; newestMtimeMs: number }>} */
  const entriesByHash = new Map()

  for (const dirent of readdirSync(cacheDir, { withFileTypes: true })) {
    if (!dirent.isFile()) continue
    const fullPath = join(cacheDir, dirent.name)
    const stats = statSync(fullPath)
    const key = getCacheEntryKey(dirent.name)
    const existing = entriesByHash.get(key)

    if (existing) {
      existing.files.push(fullPath)
      existing.totalSize += stats.size
      if (stats.mtimeMs > existing.newestMtimeMs) {
        existing.newestMtimeMs = stats.mtimeMs
      }
    } else {
      entriesByHash.set(key, {
        files: [fullPath],
        totalSize: stats.size,
        newestMtimeMs: stats.mtimeMs,
      })
    }
  }

  const sortedEntries = Array.from(entriesByHash.values()).sort((a, b) => b.newestMtimeMs - a.newestMtimeMs)

  let keptLight = 0
  let keptHeavy = 0
  let keptBytes = 0
  let deletedEntries = 0
  let deletedFiles = 0
  let prunedBytes = 0

  for (const entry of sortedEntries) {
    const isHeavy = entry.totalSize >= HEAVY_ENTRY_BYTES
    const shouldKeep = isHeavy ? keptHeavy < keepHeavy : keptLight < keepLight

    if (shouldKeep) {
      if (isHeavy) {
        keptHeavy += 1
      } else {
        keptLight += 1
      }
      keptBytes += entry.totalSize
      continue
    }

    deletedEntries += 1
    prunedBytes += entry.totalSize
    for (const filePath of entry.files) {
      unlinkSync(filePath)
      deletedFiles += 1
    }
  }

  const keptTotal = keptLight + keptHeavy
  console.log(
    `[clean-cache] Pruned ${deletedEntries} old cache entries (${deletedFiles} files, freed ${formatSize(prunedBytes)}). Kept ${keptTotal} recent entries (${keptHeavy} heavy, ${keptLight} light; ${formatSize(keptBytes)}).`,
  )
  return freedBytes + prunedBytes
}

function cleanWorkspaceArtifacts(rootDir, includeNext) {
  const workspaceDirs = getWorkspaceDirs(rootDir)
  const summary = { removed: [], failed: [], freedBytes: 0 }

  for (const dir of workspaceDirs) {
    const isRoot = dir === rootDir

    for (const dirName of NOISE_DIR_NAMES) {
      removeTarget(rootDir, join(dir, dirName), summary)
    }

    // Per-workspace .turbo folders contain only local run logs (root .turbo is handled separately).
    if (!isRoot) {
      removeTarget(rootDir, join(dir, '.turbo'), summary)
    }

    if (includeNext) {
      for (const nextDirName of NEXT_CACHE_DIR_NAMES) {
        removeTarget(rootDir, join(dir, nextDirName), summary)
      }
    }

    // Remove TypeScript incremental build caches (*.tsbuildinfo) at workspace roots.
    for (const dirent of readdirSync(dir, { withFileTypes: true })) {
      if (dirent.isFile() && dirent.name.endsWith('.tsbuildinfo')) {
        removeTarget(rootDir, join(dir, dirent.name), summary)
      }
    }
  }

  if (summary.removed.length > 0) {
    console.log(
      `[clean-cache] Removed ${summary.removed.length} generated artifact(s) (freed ${formatSize(summary.freedBytes)}): ${summary.removed.join(', ')}`,
    )
  } else {
    console.log('[clean-cache] No generated test/report artifacts to remove.')
  }

  if (summary.failed.length > 0) {
    console.warn(
      `[clean-cache] Could not remove ${summary.failed.length} path(s) (stop running dev/test processes and retry): ${summary.failed.join('; ')}`,
    )
  }

  return summary.freedBytes
}

function main() {
  const args = process.argv.slice(2)
  const rootDir = process.cwd()
  const removeAll = args.includes('--all')
  const includeNext = removeAll || args.includes('--next')

  const turboFreed = pruneTurboCache(rootDir, args, removeAll)
  const artifactsFreed = cleanWorkspaceArtifacts(rootDir, includeNext)
  const totalFreed = turboFreed + artifactsFreed

  console.log(`[clean-cache] Total freed: ${formatSize(totalFreed)}.`)
  if (!includeNext) {
    console.log(
      '[clean-cache] Tip: run `pnpm run clean-cache:next` to also clear .next caches, or `-- --all` for a full reset.',
    )
  }
}

main()
