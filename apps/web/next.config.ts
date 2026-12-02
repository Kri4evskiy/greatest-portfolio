import bundleAnalyzer from '@next/bundle-analyzer'
import { withSentryConfig } from '@sentry/nextjs/config'
import type { NextConfig } from 'next'
import createNextIntlPlugin from 'next-intl/plugin'
import { getSecurityHeaders } from './config/security-headers.config'
import { resolveNormalizedApiInternalUrl } from './config/utils/url-origin.util'

const withNextIntl = createNextIntlPlugin('./src/shared/i18n/request.ts')

const withBundleAnalyzer = bundleAnalyzer({
  enabled: process.env.ANALYZE === 'true',
})

const apiInternalUrl = resolveNormalizedApiInternalUrl()

const nextConfig: NextConfig = {
  ...(process.env.DOCKER_STANDALONE === 'true' ? { output: 'standalone' } : {}),
  ...(process.env.NEXT_DIST_DIR ? { distDir: process.env.NEXT_DIST_DIR } : {}),
  poweredByHeader: false,
  reactStrictMode: true,
  // Required for PostHog `/ingest/e/` endpoints whose paths end with a trailing slash
  skipTrailingSlashRedirect: true,
  reactCompiler: {
    compilationMode: 'infer',
    panicThreshold: 'none',
  },
  transpilePackages: ['@repo/ui', '@repo/shared-schemas'],
  experimental: {
    optimizePackageImports: ['lucide-react', 'd3', '@repo/ui', '@repo/shared-schemas'],
  },
  async headers() {
    const cvPdfAssetHeaders = getSecurityHeaders(undefined, undefined, {
      allowSameOriginFraming: true,
    })

    return [
      {
        source: '/(.*)',
        headers: getSecurityHeaders(),
      },
      {
        source: '/cv/:path+',
        headers: cvPdfAssetHeaders,
      },
    ]
  },
  async rewrites() {
    return [
      {
        source: '/ingest/static/:path*',
        destination: 'https://eu-assets.i.posthog.com/static/:path*',
      },
      {
        source: '/ingest/:path*',
        destination: 'https://eu.i.posthog.com/:path*',
      },
      {
        source: '/api/:path*',
        destination: `${apiInternalUrl}/api/:path*`,
      },
    ]
  },
}

const composedConfig = withNextIntl(withBundleAnalyzer(nextConfig))

const sentryAuthToken = process.env.SENTRY_AUTH_TOKEN?.trim()

export default withSentryConfig(composedConfig, {
  org: process.env.SENTRY_ORG || 'kri4evskiy',
  project: process.env.SENTRY_PROJECT || 'workfolio-web',
  ...(sentryAuthToken ? { authToken: sentryAuthToken } : {}),
  silent: !process.env.CI,
  telemetry: false,
  widenClientFileUpload: true,
  sourcemaps: {
    upload: Boolean(sentryAuthToken),
    delete: true,
  },
  bundleSizeOptimizations: {
    excludeDebugStatements: true,
    excludeReplayIframe: true,
    excludeReplayShadowDom: true,
    excludeReplayWorker: true,
  },
})
