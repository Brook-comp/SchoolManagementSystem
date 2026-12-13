/** @type {import('next').NextConfig} */
const nextConfig = {
  // ── Docker / standalone build ───────────────────────────────────────────────
  // Produces a self-contained `.next/standalone` directory that includes only
  // the node_modules actually needed at runtime.  This is what you COPY into
  // a Docker image — no `npm install` required inside the container.
  output: "standalone",

  experimental: {
    serverActions: {
      bodySizeLimit: "100mb",
    },
  },

  // Allow large file uploads for study materials (up to 100MB)
  api: {
    bodyParser: {
      sizeLimit: "100mb",
    },
  },
};

module.exports = nextConfig;
