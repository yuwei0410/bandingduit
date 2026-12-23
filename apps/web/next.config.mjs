import path from 'node:path';

/** @type {import('next').NextConfig} */
const config = { turbopack: { root: path.join(import.meta.dirname, '../..') } };

export default config;
