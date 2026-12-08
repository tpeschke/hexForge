import { build } from 'esbuild'
import { readdir } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const distDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../dist')

async function collectMinifiableFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = []

  for (const entry of entries) {
    const fullPath = path.join(directory, entry.name)
    if (entry.isDirectory()) {
      // Already-minified libraries copied in by prebuiltVendorPlugin.
      // Re-minifying them pulls multi-megabyte graphs back into memory.
      if (entry.name === 'vendor') continue
      files.push(...await collectMinifiableFiles(fullPath))
    } else if (entry.name.endsWith('.js') || entry.name.endsWith('.css')) {
      files.push(fullPath)
    }
  }

  return files
}

const files = await collectMinifiableFiles(distDir)

if (files.length === 0) {
  throw new Error(`No JS/CSS files found to minify in ${distDir}`)
}

for (const file of files) {
  await build({
    entryPoints: [file],
    outfile: file,
    allowOverwrite: true,
    minify: true,
    bundle: false,
    legalComments: 'none',
    logLevel: 'error',
  })
  console.log(`minified ${path.relative(distDir, file)}`)
}
