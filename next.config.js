/** @type {import('next').NextConfig} */
const nextConfig = {
  // ── Docker / standalone build ───────────────────────────────────────────────
  // Produces a self-contained `.next/standalone` directory that includes only
  // the node_modules actually needed at runtime.  This is what you COPY into
  // a Docker image — no `npm install` required inside the container.
  output: "standalone",

  experimental: {
    serverActions: {
      bodySizeLimit: "50mb",
    },
  },
};

module.exports = nextConfig;
