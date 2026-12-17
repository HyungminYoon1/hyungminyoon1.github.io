import { publicImagePaths } from './verify-public-image.mjs';

export const publicFiles = Object.freeze([
  'index.html',
  '404.html',
  'about/index.html',
  'projects/index.html',
  'learning/index.html',
  'projects/nodease/index.html',
  'projects/storeops/index.html',
  'projects/hmmwv/index.html',
  'projects/web-lab/index.html',
  'assets/styles.css',
  'assets/site.js',
  'assets/cover-motion.js',
  'assets/fiber-wide.json',
  'assets/fiber-tall.json',
  'assets/favicon.svg',
  ...publicImagePaths,
  'evidence/storeops-summary.json',
  'robots.txt',
  'sitemap.xml',
  '.nojekyll',
]);
