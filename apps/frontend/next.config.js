/** @type {import('next').NextConfig} */
const nextConfig = {
  transpilePackages: ['@evo-duel/shared'],
  experimental: {
    optimizePackageImports: ['@evo-duel/shared'],
  },
};

module.exports = nextConfig;
