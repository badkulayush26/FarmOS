/** @type {import('next').NextConfig} */
const nextConfig = {
  // Next 13.5 still gates Server Actions behind a flag; every mutation in
  // lib/actions.ts depends on it.
  experimental: {
    serverActions: true,
  },
  images: { unoptimized: true },
};

module.exports = nextConfig;
