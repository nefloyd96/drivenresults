import { withSentryConfig } from '@sentry/nextjs/config'

/** @type {import('next').NextConfig} */
const nextConfig = {
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
}

export default withSentryConfig(nextConfig, {
  org: 'drvnresults',
  project: 'drivenresults',
  // Source maps upload only when SENTRY_AUTH_TOKEN is set at build time.
  authToken: process.env.SENTRY_AUTH_TOKEN,
  silent: !process.env.CI,
})
