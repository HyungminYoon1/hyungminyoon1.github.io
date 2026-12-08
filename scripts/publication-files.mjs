import { publicFiles } from './public-files.mjs';

const mailDomain = 'hmyoon.com';
export const contactPage = 'about/index.html';
export const contactHref = `mailto:hello@${mailDomain}`;

export function findUnapprovedEmail(file, text) {
  const attribute = `href="${contactHref}"`;
  // Mask one public link while preserving the positions of any other addresses.
  const checked = file === contactPage ? text.replace(attribute, ' '.repeat(attribute.length)) : text;
  return /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/i.exec(checked);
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
