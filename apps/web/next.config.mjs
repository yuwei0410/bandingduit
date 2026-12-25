import path from 'node:path';

/** @type {import('next').NextConfig} */
const config = {
  turbopack: { root: path.join(import.meta.dirname, '../..') },
  transpilePackages: ['@bandingduit/catalogue'], // written in TypeScript
  // The comparison used to have one address. Links to it lead to the card list.
  redirects: async () => [{ source: '/compare', destination: '/cards', permanent: false }],
};

export default config;
