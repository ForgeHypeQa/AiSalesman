import type { NextConfig } from 'next';

const config: NextConfig = {
  async headers() {
    return [
      // The chat window is the only page other websites may put in a frame.
      {
        source: '/((?!widget/).*)',
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
        ],
      },
    ];
  },
};

export default config;
