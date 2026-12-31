import { publicImagePaths } from './verify-public-image.mjs';

const portfolioPages = [
  'index.html',
  'about/index.html',
  'projects/index.html',
  'learning/index.html',
  'projects/nodease/index.html',
  'projects/storeops/index.html',
  'projects/hmmwv/index.html',
  'projects/web-lab/index.html',
];

export const publicFiles = Object.freeze([
  ...portfolioPages,
  ...portfolioPages.map(file => 'en/' + file),
  '404.html',
  'assets/language.js',
  'assets/styles.css',
  'assets/site.js',
  'assets/cover-motion.js',
  'assets/fiber-wide.json',
  'assets/fiber-tall.json',
  'assets/favicon.svg',
  ...publicImagePaths,
  'evidence/storeops-summary.json',
  'en/evidence/storeops-summary.json',
  'robots.txt',
  'sitemap.xml',
  '.nojekyll',
]);
