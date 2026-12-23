/** @type {import('next').NextConfig} */
const nextConfig = {
  images: {
    unoptimized: true,
  },
  // On Vercel, /api/* is served by the Django function in api/index.py.
  // Locally, proxy it to the Django dev server.
  async rewrites() {
    if (process.env.NODE_ENV !== 'development') {
      return [{ source: '/api/:path*', destination: '/api/index' }]
    }
    const backend = process.env.DJANGO_DEV_URL ?? 'http://127.0.0.1:8000'
    return [{ source: '/api/:path*', destination: `${backend}/api/:path*` }]
  },
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Strict-Transport-Security', value: 'max-age=63072000' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
    ]
  },
}

export default nextConfig
