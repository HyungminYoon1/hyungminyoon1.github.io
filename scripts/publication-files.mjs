import { publicFiles } from './public-files.mjs';

const mailDomain = 'hmyoon.com';
export const contactPage = 'about/index.html';
export const contactAddress = `hello@${mailDomain}`;
const visibleContact = `<strong class="contact-address">${contactAddress}</strong>`;
const formerContact = [
  `href="mailto:${contactAddress}"`,
  `<span class="contact-address">${contactAddress}</span>`,
];

export function findUnapprovedEmail(file, text, historical = false) {
  if (file === contactPage || file === 'en/' + contactPage) {
    // Only archived pages used the previous contact link and markup.
    const fragments = historical && file === contactPage && !text.includes(visibleContact) ? formerContact : [visibleContact];
    for (const fragment of fragments) {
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
