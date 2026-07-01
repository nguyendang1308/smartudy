import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./i18n/request.ts");

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  // Emit a self-contained build for the Docker image (see frontend/Dockerfile).
  output: "standalone",
};

export default withNextIntl(nextConfig);
