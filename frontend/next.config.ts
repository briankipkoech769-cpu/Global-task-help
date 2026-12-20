import type { NextConfig } from 'next';
import path from 'node:path';

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.join(__dirname, '..'),
  async redirects() {
    return [
      { source: '/index.html', destination: '/', permanent: true },
      { source: '/Register.html', destination: '/register', permanent: true },
      { source: '/login.html', destination: '/login', permanent: true },
      { source: '/Activation.html', destination: '/activation', permanent: true },
      { source: '/Dashboard.html', destination: '/dashboard', permanent: true },
      { source: '/Admin.html', destination: '/admin', permanent: true }
    ];
  }
};

export default nextConfig;
