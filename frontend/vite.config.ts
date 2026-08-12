import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import type { ServerResponse } from 'http'
import { resolve } from 'path'

type SoftProxyOpts = {
  target: string
  changeOrigin?: boolean
  timeout?: number
  proxyTimeout?: number
  configure?: (proxy: {
    on: (event: 'error', cb: (err: Error, req: unknown, res: unknown) => void) => void
  }) => void
}

/** When upstream is down, return 200 JSON instead of 502 to avoid browser console spam from ops polls. */
function softDownProxy(
  target: string,
  body: Record<string, unknown>,
  extra: { timeout?: number; proxyTimeout?: number } = {},
): SoftProxyOpts {
  return {
    target,
    changeOrigin: true,
    ...extra,
    configure(proxy) {
      proxy.on('error', (err, _req, res) => {
        const msg = err instanceof Error ? err.message : String(err)
        console.warn(`[vite] proxy ${target} unreachable: ${msg}`)
        const r = res as ServerResponse | undefined
        if (r && typeof r.writeHead === 'function' && !r.headersSent) {
          r.writeHead(200, { 'Content-Type': 'application/json' })
          r.end(JSON.stringify(body))
        }
      })
    },
  }
}

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: {
      '@': resolve(__dirname, 'src'),
    },
  },
  build: {
    // Rolldown (Vite 8) : codeSplitting remplace advancedChunks (déprécié).
    rolldownOptions: {
      output: {
        codeSplitting: {
          groups: [
            {
              name: 'react-vendor',
              test: /[\\/]node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
            {
              name: 'react-router',
              test: /[\\/]node_modules[\\/]react-router(?:-dom)?[\\/]/,
            },
            {
              name: 'charts',
              test: /[\\/]node_modules[\\/](recharts|react-smooth|d3-[^\\/]+|victory-vendor|internmap|decimal\.js-light)[\\/]/,
            },
          ],
        },
      },
    },
    chunkSizeWarningLimit: 600,
  },
  server: {
    // Bind IPv4 only — same rationale as AI uvicorn (--host 127.0.0.1): avoids
    // localhost → ::1 vs 127.0.0.1 mismatch that breaks Vite HMR WebSocket (HTTP 400).
    host: '127.0.0.1',
    port: 5173,
    strictPort: true,
    ws: {
      host: '127.0.0.1',
      protocol: 'ws',
      clientPort: 5173,
    },
    // Proxies target 127.0.0.1 so Node does not try ::1 when upstreams listen on IPv4 only.
    proxy: {
      '/api': {
        target: 'http://127.0.0.1:8080',
        changeOrigin: true,
        timeout: 600000, // 10 min — incentive + GGUF CPU
        proxyTimeout: 600000,
      },
      '/actuator': softDownProxy('http://127.0.0.1:8080', { status: 'DOWN' }),
      '/v1': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        timeout: 600000,
        proxyTimeout: 600000,
      },
      '/health': softDownProxy(
        'http://127.0.0.1:8000',
        {
          status: 'unreachable',
          model_loaded: false,
          model_path: '',
          stub_mode: false,
          qdrant_connected: false,
          rag_backend: '',
          n_threads: 0,
        },
        { timeout: 60000, proxyTimeout: 60000 },
      ),
      '/rag': {
        target: 'http://127.0.0.1:8000',
        changeOrigin: true,
        timeout: 120000,
        proxyTimeout: 120000,
      },
    },
  },
})
