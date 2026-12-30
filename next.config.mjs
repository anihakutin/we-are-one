export default {
  serverExternalPackages: ["unpdf"],
  devIndicators: false,
  poweredByHeader: false,
  experimental: { cpus: 2 },
  async redirects() {
    if (process.env.VERCEL_ENV !== "production") return [];
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "[a-zA-Z0-9-]+\\.vercel\\.app" }],
        destination: "https://jewishfamilytree.org/:path*",
        permanent: true,
      },
    ];
  },
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "Referrer-Policy", value: "same-origin" },
          { key: "X-Frame-Options", value: "DENY" },
        ],
      },
    ];
  },
};
