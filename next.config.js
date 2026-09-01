/** @type {import('next').NextConfig} */
const nextConfig = {
  output: 'standalone',
  // Keep dev hot-reload chunks separate from production build artifacts.
  distDir: process.env.NODE_ENV === 'development' ? '.next-dev' : '.next',
  // The App Server runtime is launched dynamically, so Next cannot discover
  // it through static imports while producing the standalone deployment.
  outputFileTracingIncludes: {
    '/api/planning': ['./node_modules/@openai/codex/**/*', './node_modules/@openai/codex-*/**/*'],
    '/api/planning/stream': ['./node_modules/@openai/codex/**/*', './node_modules/@openai/codex-*/**/*']
  },
  // Authentication, sessions, and thread locks are runtime state. They must
  // never be inspected or copied into a standalone application build.
  outputFileTracingExcludes: {
    '*': ['./.codex-runtime/**/*']
  }
};

module.exports = nextConfig;
