import type { NextConfig } from "next";

const config: NextConfig = {
  transpilePackages: ["@aissistance/core", "@aissistance/playbooks"],
  poweredByHeader: false,
};

export default config;
