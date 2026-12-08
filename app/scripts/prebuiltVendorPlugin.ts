import { createRequire } from 'node:module'
import { cp, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import type { Plugin } from 'vite'

// Mermaid (about 9 MB of prebuilt ESM) and the html2pdf / html2canvas bundles
// are already compiled. Rollup parses every one of those modules into an AST
// during "rendering chunks", which peaks around 1.2 GB RSS and is OOM-killed
// (exit 137) on the production VPS. Serve the prebuilt files as static assets
// instead so they never enter the module graph.
const require = createRequire(import.meta.url)
const appDir = path.dirname(fileURLToPath(import.meta.url))

const mermaidVersion = require('mermaid/package.json').version as string
const html2pdfVersion = require('html2pdf.js/package.json').version as string
const html2canvasVersion = require('html2canvas/package.json').version as string

export const mermaidPublicUrl = `/vendor/mermaid/mermaid.esm.min.mjs?v=${mermaidVersion}`
export const html2canvasPublicUrl = `/vendor/html2canvas.esm.js?v=${html2canvasVersion}`
export const html2pdfPublicUrl = `/vendor/html2pdf-loader.js?v=${html2pdfVersion}`

const externalPaths: Record<string, string> = {
    mermaid: mermaidPublicUrl,
    html2canvas: html2canvasPublicUrl,
    'html2pdf.js': html2pdfPublicUrl,
}

export function prebuiltVendorLibraries(): Plugin {
    let outDir = path.resolve(appDir, '../dist')

    return {
        name: 'prebuilt-vendor-libraries',
        apply: 'build',
        config() {
            return {
                build: {
                    rollupOptions: {
                        external: Object.keys(externalPaths),
                        output: {
                            paths: externalPaths,
                        },
                    },
                },
            }
        },
        configResolved(config) {
            outDir = path.resolve(config.root, config.build.outDir)
        },
        async closeBundle() {
            await copyPrebuiltVendors(outDir)
        },
    }
}

function shouldCopyMermaidFile(root: string, src: string) {
    const rel = path.relative(root, src)
    if (rel === '') return true
    if (src.endsWith('.map') || src.endsWith('.d.ts')) return false

    const parts = rel.split(path.sep)
    if (parts[0] === 'chunks') {
        return parts.length === 1 || parts[1] === 'mermaid.esm.min'
    }

    return parts.length === 1 && parts[0] === 'mermaid.esm.min.mjs'
}

async function copyPrebuiltVendors(outDir: string) {
    const vendorDir = path.join(outDir, 'vendor')
    const mermaidSrc = path.dirname(require.resolve('mermaid/package.json'))
    const mermaidDist = path.join(mermaidSrc, 'dist')
    const html2pdfDist = path.dirname(require.resolve('html2pdf.js/package.json'))
    const html2canvasDist = path.join(path.dirname(require.resolve('html2canvas/package.json')), 'dist')

    await mkdir(vendorDir, { recursive: true })
    await cp(mermaidDist, path.join(vendorDir, 'mermaid'), {
        recursive: true,
        filter: (src) => shouldCopyMermaidFile(mermaidDist, src),
    })

    const html2pdfBundle = path.join(html2pdfDist, 'dist', 'html2pdf.bundle.min.js')
    await cp(html2pdfBundle, path.join(vendorDir, 'html2pdf.bundle.min.js'))
    await cp(
        path.join(html2pdfDist, 'dist', 'html2pdf.bundle.min.js.LICENSE.txt'),
        path.join(vendorDir, 'html2pdf.bundle.min.js.LICENSE.txt'),
    )

    const html2canvasOut = path.join(vendorDir, 'html2canvas.esm.js')
    await build({
        entryPoints: [path.join(html2canvasDist, 'html2canvas.esm.js')],
        outfile: html2canvasOut,
        allowOverwrite: true,
        minify: true,
        bundle: false,
        format: 'esm',
        legalComments: 'none',
        logLevel: 'error',
    })

    const loader = `const src = ${JSON.stringify(`/vendor/html2pdf.bundle.min.js?v=${html2pdfVersion}`)}
export default await new Promise((resolve, reject) => {
  if (globalThis.html2pdf) {
    resolve(globalThis.html2pdf)
    return
  }
  const script = document.createElement('script')
  script.src = src
  script.async = true
  script.onload = () => {
    if (globalThis.html2pdf) resolve(globalThis.html2pdf)
    else reject(new Error('html2pdf.js loaded without registering html2pdf'))
  }
  script.onerror = () => reject(new Error('Failed to load html2pdf.js'))
  document.head.appendChild(script)
})
`
    await writeFile(path.join(vendorDir, 'html2pdf-loader.js'), loader)
    console.log('copied prebuilt mermaid, html2pdf, and html2canvas into dist/vendor')
}
