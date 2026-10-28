/** @type {import('next').NextConfig} */
const nextConfig={transpilePackages:['@axiom/core','@axiom/db','@axiom/engine','@axiom/polymarket'],reactStrictMode:true,serverExternalPackages:['pg']};
export default nextConfig;
