import { publicFiles } from './public-files.mjs';

const mailDomain = 'hmyoon.com';
export const contactPage = 'about/index.html';
export const contactAddress = `hello@${mailDomain}`;
export const contactHref = `mailto:${contactAddress}`;
const publicContactFragments = [
  `href="${contactHref}"`,
  `<span class="contact-address">${contactAddress}</span>`,
];

export function findUnapprovedEmail(file, text) {
  if (file === contactPage) {
    // Allow each intended use once and keep finding positions accurate.
    for (const fragment of publicContactFragments) {
      text = text.replace(fragment, ' '.repeat(fragment.length));
    }
  }
  return /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(text);
}

export const repositoryFiles = Object.freeze([
  ...publicFiles,
  '.gitignore',
  'README.md',
  'package.json',
  'scripts/public-files.mjs',
  'scripts/publication-files.mjs',
  'scripts/build.mjs',
  'scripts/preview.mjs',
  'scripts/verify.mjs',
  'scripts/verify-public-image.mjs',
  'scripts/audit-publication.mjs',
  '.github/workflows/pages.yml',
]);
