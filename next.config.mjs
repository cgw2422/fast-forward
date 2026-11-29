/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // Lint runs in dev and CI (`npm run lint`), not during deploy builds — ESLint
  // is a dev dependency and may not be installed in production.
  eslint: { ignoreDuringBuilds: true },
  // web-push and node-cron are Node-only and reach for 'http'/'https'.
  // instrumentation.ts already guards them behind a NEXT_RUNTIME check, but the
  // bundler still resolves them while building the edge copy of that file,
  // which has no such modules — enough to fail every page in `next dev`.
  serverExternalPackages: ['web-push', 'node-cron'],
  webpack(config, { nextRuntime }) {
    if (nextRuntime === 'edge') {
      // That branch never runs on the edge, so leave it out of the bundle.
      config.resolve.alias = {
        ...config.resolve.alias,
        './instrumentation-node': false,
        'web-push': false,
        'node-cron': false,
      };
    }
    return config;
  },
  async headers() {
    return [
      {
        // The OCR engine and model are vendored and immutable; a year of
        // caching keeps the second scan instant and offline-capable.
        source: '/tesseract/:file*',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'no-cache, no-store, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
        ],
      },
    ];
  },
};
export default nextConfig;
