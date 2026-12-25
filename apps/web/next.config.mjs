import path from 'node:path';

/** @type {import('next').NextConfig} */
const config = {
  turbopack: { root: path.join(import.meta.dirname, '../..') },
  transpilePackages: ['@bandingduit/catalogue'], // written in TypeScript
};

export default config;
