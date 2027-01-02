import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { runInNewContext } from 'node:vm';
import { publicFiles } from './public-files.mjs';
import { contactAddress, contactPage, findUnapprovedEmail } from './publication-files.mjs';
import { verifyPublicImage } from './verify-public-image.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const allowed = new Set(publicFiles);
const htmlFiles = publicFiles.filter(file => file.endsWith('.html'));
const siteOrigin = 'https://hyungminyoon1.github.io';
const journalHome = 'https://devlog-yoon.tistory.com/';
const hmmwvResultsSite = 'https://hmmwv-rag.hmyoon.com/';
const webLabSite = 'https://hyungminyoon1.github.io/web-lab/';
const labApps = new Map([
  [siteOrigin + '/internet-security-study/', '인터넷보안 학습실'],
  [siteOrigin + '/engineer-practice/', '정보처리기사 실기 학습실'],
  [siteOrigin + '/traffic-lab/', '정체 연구소'],
]);
const externalPages = new Set([
  webLabSite,
  ...labApps.keys(),
  'https://www.dvidshub.net/image/6823052/humvee',
  journalHome,
  hmmwvResultsSite,
]);
const content = new Map();
const buffers = new Map();
const ids = new Map();
const decoder = new TextDecoder('utf-8', { fatal: true });
let localLinks = 0;
let externalLinks = 0;
for (const file of publicFiles) {
  const bytes = await readFile(path.join(root, file));
  buffers.set(file, bytes);
  if (/\.(?:png|webp)$/.test(file)) {
    verifyPublicImage(file, bytes);
    continue;
  }
  assert(!(bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf), `UTF-8 BOM: ${file}`);
  const text = decoder.decode(bytes);
  assert(!text.includes('\uFFFD'), `Replacement character: ${file}`);
  content.set(file, text);
  assert(!/file:\/\/|\b[A-Z]:[\\/]|\\Users\\/i.test(text), `Local path: ${file}`);
  assert(!findUnapprovedEmail(file, text), `Unexpected email address: ${file}`);
  assert(!/(?<![A-Za-z0-9])01[016789][- ]?\d{3,4}[- ]?\d{4}(?![A-Za-z0-9])/.test(text), `Phone number: ${file}`);
  assert(!/AKIA[A-Z0-9]{16}|sk-[A-Za-z0-9_-]{20,}|-----BEGIN (?:RSA |EC )?PRIVATE KEY-----/.test(text), `Credential pattern: ${file}`);
  if (!file.endsWith('.html')) continue;
  const english = file.startsWith('en/');
  assert(text.includes(english ? '<html lang="en">' : '<html lang="ko">'), `Missing language: ${file}`);
  assert(text.includes('<meta charset="UTF-8">'), `Missing encoding: ${file}`);
  assert(text.includes('http-equiv="Content-Security-Policy"'), `Missing static-host CSP: ${file}`);
  assert(text.includes('name="referrer" content="no-referrer"'), `Missing referrer policy: ${file}`);
  for (const [link] of text.matchAll(/<a class="language-switch"[^>]*>/g)) {
    assert(link.includes('tabindex="0"'), 'Keep language links in the keyboard tab order: ' + file);
  }
  if (file === '404.html') {
    assert(text.includes('<meta name="robots" content="noindex">'), 'Do not index the error page.');
    const main = text.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
    assert(main?.includes('href="/?lang=ko"') && main.includes('href="/projects/?lang=ko"'), 'Keep Korean recovery links in Korean.');
    for (const link of linkTargets(text.match(/<header\b[\s\S]*?<\/header>/)[0])) {
      if (link.startsWith('/assets/') || link === '/en/') continue;
      assert(link.endsWith('?lang=ko'), 'Keep the Korean 404 navigation in Korean.');
    }
    assert(main.includes('lang="en"') && main.includes('href="/en/"') && main.includes('href="/en/projects/"'));
    assert(text.includes('href="/?lang=ko" lang="ko"') && text.includes('href="/en/" lang="en"'), 'Provide both language home links.');
    assert(!/<script\b|http-equiv="refresh"/i.test(text), 'Keep the error page static.');
  } else {
    assert(!text.includes('content="noindex'), 'Draft indexing policy: ' + file);
  }
  assert(!text.includes('개발 기록실'), `Outdated site name: ${file}`);
  assert(!text.includes('백엔드와 AI 응용 개발'), `Outdated field heading: ${file}`);
  assert(!text.includes('프로젝트의 전체 테스트를 다시 실행한 것은 아닙니다'), `Authoring note in public project copy: ${file}`);
  const title = text.match(/<title>([^<]+)<\/title>/)?.[1];
  assert(title?.endsWith(english ? ' | Hyungmin Yoon’s Portfolio' : ' | 개발 포트폴리오'), `Unexpected site title: ${file}`);
  const navigation = text.match(/<nav\b[\s\S]*?<\/nav>/)?.[0] || '';
  for (const label of english ? ['About', 'Projects', 'Learning'] : ['소개', '프로젝트', '학습 기록']) {
    assert(navigation.includes(`>${label}</a>`), `Missing navigation label ${label}: ${file}`);
  }
  assert.equal((text.match(/<h1\b/g) || []).length, 1, `Expected one main heading: ${file}`);
  assert.equal((text.match(/<main\b/g) || []).length, 1, `Expected main landmark: ${file}`);
  const entries = [...text.matchAll(/\bid="([^"]+)"/g)].map(match => match[1]);
  assert.equal(new Set(entries).size, entries.length, `Duplicate IDs: ${file}`);
  ids.set(file, new Set(entries));
  assert(!/<(?:iframe|form)\b/i.test(text), `Unexpected embedded app or data collection: ${file}`);
  assert(!/\son[a-z]+\s*=/i.test(text), `Inline event handler: ${file}`);
  for (const figure of text.matchAll(/<figure\b([^>]*)>([\s\S]*?)<\/figure>/g)) {
    const captionId = figure[1].match(/aria-labelledby="([^"]+)"/)?.[1];
    assert(captionId && entries.includes(captionId), `Missing diagram caption reference: ${file}`);
    assert(figure[2].includes(`<figcaption id="${captionId}">`), `Missing readable diagram caption: ${file}`);
    if (figure[1].includes('class="project-figure"')) {
      const link = figure[2].match(/<a class="figure-image"[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/);
      assert(link && link[1].startsWith('/assets/') && link[2].includes('<img '), `Missing original image link: ${file}`);
      assert.equal(link[2].replace(/<[^>]+>/g, '').trim(), english ? 'View full size' : '크게 보기', `Missing visible image link label: ${file}`);
    }
  }
}
function* linkTargets(html) {
  for (const [, name, value] of html.matchAll(/\b(href|src|srcset)="([^"]+)"/g)) {
    if (name === 'srcset') {
      for (const candidate of value.split(',')) yield candidate.trim().split(/\s+/, 1)[0];
    } else {
      yield value;
    }
  }
}

for (const file of htmlFiles) {
  for (const raw of linkTargets(content.get(file))) {
    assert(raw && !raw.startsWith('javascript:'), `Unsafe link: ${file}`);
    const resolved = new URL(raw, `https://portfolio.invalid/${file}`);
    if (resolved.origin !== 'https://portfolio.invalid') {
      assert.equal(resolved.protocol, 'https:', `Non-HTTPS external reference: ${file}`);
      assert(resolved.hostname === 'github.com' || externalPages.has(resolved.href), `Unexpected external destination: ${file}`);
      externalLinks += 1;
      continue;
    }
    let destination = decodeURIComponent(resolved.pathname).replace(/^\//, '');
    if (!destination || destination.endsWith('/')) destination += 'index.html';
    assert(allowed.has(destination), `Missing public link: ${file} -> ${raw}`);
    if (resolved.hash) assert(ids.get(destination)?.has(decodeURIComponent(resolved.hash.slice(1))), `Missing anchor: ${file} -> ${raw}`);
    localLinks += 1;
  }
}

// English visitors should know which demos open in Korean before following a link.
const koreanDemos = new Set([webLabSite, hmmwvResultsSite, ...labApps.keys()]);
for (const file of htmlFiles.filter(name => name.startsWith('en/'))) {
  const html = content.get(file);
  for (const [, attrs, href, body] of html.matchAll(/<a\b([^>]*\bhref="([^"]+)"[^>]*)>([\s\S]*?)<\/a>/g)) {
    if (!koreanDemos.has(href)) continue;
    assert(attrs.includes('hreflang="ko"'), 'Missing destination language in ' + file);
    const label = attrs.match(/aria-label="([^"]+)"/)?.[1];
    if (label) assert(label.includes('Korean'), 'Missing accessible language hint in ' + file);
    if (labApps.has(href)) {
      const testing = html.match(/<section class="case-section" id="testing">([\s\S]*?)<\/section>/)?.[1];
      assert(testing?.split('<a ')[0].includes('in Korean'), 'Label the apps before their links.');
    } else {
      assert(body.includes('Korean'), 'Missing visible language hint in ' + file);
    }
  }
}

// Match Git's LF text on both Windows and Linux. A stale header stylesheet can hide both language links.
for (const asset of ['assets/styles.css', 'assets/site.js']) {
  const version = createHash('sha256').update(content.get(asset).replaceAll('\r\n', '\n')).digest('hex').slice(0, 12);
  const url = '/' + asset + '?v=' + version;
  for (const file of htmlFiles) {
    if (file === '404.html' && asset.endsWith('.js')) continue;
    const references = [...linkTargets(content.get(file))].filter(target => target.split('?')[0] === '/' + asset);
    assert.deepEqual(references, [url], 'Use ' + url + ' in ' + file);
  }
}

const sitemapUrls = [...content.get('sitemap.xml').matchAll(/<loc>([^<]+)<\/loc>/g)].map(([, url]) => url);
assert(htmlFiles.includes('404.html'), 'Publish a custom 404 page.');
const pageUrls = htmlFiles.filter(file => file !== '404.html')
  .map(file => new URL(file.replace(/(?:^|\/)index\.html$/, '/'), siteOrigin).href);
assert.deepEqual(sitemapUrls.sort(), pageUrls.sort(), 'Sitemap must list exactly the indexable HTML pages.');
const sitemapDirective = 'Sitemap: ' + new URL('/sitemap.xml', siteOrigin).href;
assert(content.get('robots.txt').split(/\r?\n/).includes(sitemapDirective), 'robots.txt must link to the sitemap.');

function verifySharePreview(html, pageUrl, type, image) {
  // Link crawlers read the initial HTML, including image URLs carried in content attributes.
  const head = html.split('</head>')[0];
  const preview = new Map();
  for (const [, key, value] of head.matchAll(/<meta property="(og:[\w:]+)" content="([^"]*)"/g)) {
    assert(!preview.has(key), 'Duplicate ' + key + ' in ' + pageUrl.pathname);
    preview.set(key, value);
  }
  for (const key of ['og:title', 'og:description', 'og:image:alt']) {
    assert(preview.get(key)?.trim(), 'Missing ' + key + ' in ' + pageUrl.pathname);
  }
  assert.equal(preview.get('og:type'), type);
  const english = pageUrl.pathname.startsWith('/en/');
  assert.equal(preview.get('og:locale'), english ? 'en_US' : 'ko_KR');
  assert.equal(preview.get('og:site_name'), english ? 'Hyungmin Yoon’s Developer Portfolio' : '윤형민 개발 포트폴리오');
  assert.equal(preview.get('og:url'), pageUrl.href);
  assert(allowed.has(image.src.slice(1)), 'Unpublished preview image: ' + image.src);
  assert.equal(preview.get('og:image'), new URL(image.src, pageUrl).href);
  assert.equal(preview.get('og:image:type'), 'image/' + path.extname(image.src).slice(1));
  assert.equal(preview.get('og:image:width'), image.width);
  assert.equal(preview.get('og:image:height'), image.height);
  return preview;
}

// Exercise the early language decision with no cookies, storage or network.
const entryUrl = siteOrigin + '/projects/hmmwv/';
for (const [languages, language, search, redirect] of [
  [['ko'], 'ko', '', false],
  [['KO-kr', 'en'], 'KO-kr', '', false],
  [['ja-JP', 'ko-KR'], 'ja-JP', '', true],
  [['en'], 'en', '?lang=ko', false],
  [[], 'ko-KR', '', false],
  [undefined, 'fr-FR', '?ref=notes', true],
  [[], '', '', true],
]) {
  let destination;
  const initial = entryUrl + search + '#results';
  runInNewContext(content.get('assets/language.js'), {
    URL, navigator: { languages, language },
    location: { href: initial, replace(url) { destination = url.href; } },
    document: { querySelector: () => ({ href: siteOrigin + '/en/projects/hmmwv/' }) },
  });
  assert.equal(destination, redirect ? initial.replace('/projects/', '/en/projects/') : undefined);
}

// Language pairs must keep the same sections, destinations, images and measured results.
for (const file of htmlFiles.filter(file => file.startsWith('en/'))) {
  const original = file.slice(3);
  const route = '/' + original.replace(/index\.html$/, '');
  const ko = content.get(original);
  const en = content.get(file);
  for (const [lang, html] of [['ko', ko], ['en', en]]) {
    const picker = html.match(/<div class="language-picker" role="group"[^>]*>([\s\S]*?)<\/div>/)?.[1];
    assert(picker, 'Missing language selector in ' + file);
    const codes = [...picker.matchAll(/<(a|span)\b[^>]* lang="(ko|en)"[^>]*>(KO|EN)/g)];
    assert.deepEqual(codes.map(([, , code, label]) => [code, label]), [['ko', 'KO'], ['en', 'EN']]);
    for (const [tag, element, code] of codes) {
      assert.equal(element, lang === code ? 'span' : 'a');
      assert.equal(tag.includes('aria-current="true"'), lang === code);
      if (code !== lang) assert(tag.includes('hreflang="' + code + '"'));
    }
    assert(html.includes('<link rel="alternate" hreflang="ko" href="' + route + '?lang=ko">'));
    assert(html.includes('<link rel="alternate" hreflang="en" href="/en' + route + '">'));
    assert(html.includes('<link rel="alternate" hreflang="x-default" href="' + route + '">'));
  }
  assert(ko.includes('<a class="language-switch" href="/en' + route + '" lang="en"'));
  assert(en.includes('<a class="language-switch" href="' + route + '?lang=ko" lang="ko"'));
  assert(ko.indexOf('<script src="/assets/language.js"></script>') > 0 && ko.indexOf('language.js') < ko.indexOf('</head>'));
  assert(!en.includes('language.js'), 'Explicit English URLs must never redirect back.');
  assert(!/[가-힣]/.test(en.replace(/<a class="language-switch"[^>]*>[\s\S]*?<\/a>/, '')), 'Untranslated text in ' + file);
  assert.deepEqual([...ids.get(file)], [...ids.get(original)], 'Mismatched anchors in ' + file);
  const pageLinks = html => [...linkTargets(html.slice(html.indexOf('<body')).replace(/<a class="language-switch"[^>]*>/, ''))];
  const expected = pageLinks(ko).map(href => /^\/(?!assets\/)/.test(href) ? '/en' + href : href);
  assert.deepEqual(pageLinks(en), expected, 'Mismatched destinations in ' + file);
  const measures = html => html.match(/\d+\.\d+(?=%|\s*ms)/g);
  assert.deepEqual(measures(en), measures(ko), 'Mismatched metrics in ' + file);
  const image = ko.match(/property="og:image" content="https:\/\/[^/]+([^"]+)"/)[1];
  const preview = verifySharePreview(en, new URL('/en' + route, siteOrigin),
    /<body [^>]*data-project=/.test(ko) ? 'article' : 'website', {
      src: image, width: ko.match(/property="og:image:width" content="(\d+)"/)[1],
      height: ko.match(/property="og:image:height" content="(\d+)"/)[1],
    });
  assert.equal(preview.get('og:description'), en.match(/<meta name="description" content="([^"]+)">/)?.[1]);
}
assert.equal(htmlFiles.filter(file => file.startsWith('en/')).length * 2 + 1, htmlFiles.length);
const englishProfile = content.get('en/' + contactPage);
assert(englishProfile.includes('Seoul Cyber University') && englishProfile.includes('Engineer Information Processing · 2026'));
assert(englishProfile.includes(`<strong class="contact-address">${contactAddress}</strong>`) && !englishProfile.includes('mailto:'));
assert(content.get('en/projects/storeops/index.html').includes('currently offline'));
assert(content.get('en/projects/web-lab/index.html').includes('21 web apps'));

const home = content.get('index.html');
const about = content.get(contactPage);
const projects = content.get('projects/index.html');
const learning = content.get('learning/index.html');
for (const [route, html] of [['/', home], ['/about/', about], ['/projects/', projects], ['/learning/', learning]]) {
  const preview = verifySharePreview(html, new URL(route, siteOrigin), 'website', {
    src: '/assets/portfolio-share.png', width: '1200', height: '630',
  });
  const description = html.match(/<meta name="description" content="([^"]+)">/)?.[1];
  assert.equal(preview.get('og:description'), description, 'Mismatched preview description: ' + route);
  if (route !== '/') {
    const label = html.match(/<title>([^|]+) \|/)?.[1];
    assert.equal(preview.get('og:title'), label + ' · 윤형민의 개발 포트폴리오', 'Mismatched preview title: ' + route);
  }
}
assert(home.includes('<h1 class="cover-title"><span class="sr-only">윤형민의 </span>프로젝트와 개발 기록</h1>'));
const coverNav = home.match(/<nav\b[^>]*aria-label="대표 프로젝트"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
assert(coverNav, 'Missing featured-project navigation on the cover');
const coverLinks = [...coverNav.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/g)];
assert.deepEqual(coverLinks.map(match => match[1]), ['/projects/nodease/', '/projects/storeops/', '/projects/hmmwv/', '/projects/web-lab/']);
assert(home.includes('<span>윤형민</span></a>') && home.includes('class="motion-control"'));
assert(home.includes('src="/assets/flow-sculpture.webp"') && home.includes('srcset="/assets/flow-sculpture-portrait.webp"'));
// A tile represents a short stretch of one fiber. Check the atlas and its
// coordinate map together so that an image or layout edit cannot shift the light.
for (const [shape, background] of [['wide', 'flow-sculpture'], ['tall', 'flow-sculpture-portrait']]) {
  const scene = JSON.parse(content.get('assets/fiber-' + shape + '.json'));
  const atlas = buffers.get('assets/fiber-' + shape + '.png');
  const photo = buffers.get('assets/' + background + '.webp');
  assert.deepEqual([scene.width, scene.height], [photo.readUInt16LE(26) & 0x3fff, photo.readUInt16LE(28) & 0x3fff]);
  assert(scene.tile > scene.step && scene.step > 0 && scene.columns > 0);
  const groups = new Set(scene.tracks.map(track => track.group));
  for (const group of ['inlet', 'upper', 'middle', 'lower']) assert(groups.has(group));
  let tiles = 0;
  for (const { xy } of scene.tracks) {
    assert(xy.length >= 4 && xy.length % 2 === 0);
    assert(xy.every((v, i) => Number.isInteger(v) && v >= 0 && v < (i % 2 ? scene.height : scene.width)));
    tiles += xy.length / 2;
  }
  assert.equal(atlas.readUInt32BE(16), scene.tile * scene.columns);
  assert.equal(atlas.readUInt32BE(20), scene.tile * Math.ceil(tiles / scene.columns));
}
assert(!home.includes('portrait.png') && !home.includes('project-row') && !home.includes('reading-list'));
const profileCaption = about.match(/<img [^>]*alt="윤형민의 프로필 사진"[^>]*>\s*<\/picture>\s*<figcaption id="profile-caption">([\s\S]*?)<\/figcaption>/)?.[1];
assert.deepEqual(profileCaption?.split('<br>').map(line => line.trim()), [
  '서울사이버대학교 컴퓨터공학과 재학',
  '정보처리기사 취득 · 2026',
]);
assert(about.includes('<h2 id="profile-title">안녕하세요. <span>백엔드 개발자 윤형민입니다.</span></h2>'));
assert(about.includes('<p>AI로 문서를 찾고 반복 업무를 줄이는 도구를 만듭니다.</p>'));
assert(about.includes('AI 코딩 도구'));
function verifyWebpSources(html, base, small, width, originalWidth) {
  const picture = [...html.matchAll(/<picture\b[^>]*>([\s\S]*?)<\/picture>/g)]
    .find(([, body]) => body.includes('src="/assets/' + base + '.png"'))?.[1];
  assert(picture?.includes('<source type="image/webp"'), 'Missing WebP source for ' + base);
  assert(picture.includes('srcset="/assets/' + small + '.webp ' + width + 'w, /assets/' + base + '.webp ' + originalWidth + 'w"'));
  assert(picture.includes('sizes="'), 'Missing responsive sizes for ' + base);
}
verifyWebpSources(about, 'portrait', 'portrait-small', 270, 540);
verifyWebpSources(projects, 'nodease-workflow', 'nodease-workflow-card', 960, 1680);
const profile = about.match(/<section class="about-profile"[^>]*>[\s\S]*?<\/section>/)?.[0] || '';
const contact = profile.match(/<address\b[^>]*>[\s\S]*?<\/address>/)?.[0];
const projectLink = profile.indexOf('href="/projects/"');
assert(contact && projectLink >= 0 && profile.indexOf(contact) > projectLink, 'Contact must follow the project link inside the profile');
assert(about.indexOf(profile) < about.indexOf('id="approach"'), 'Contact must precede the AI tools note');
assert(contact.includes(`연락처: <strong class="contact-address">${contactAddress}</strong>`), 'Missing labeled contact address');
assert(contact.includes('class="contact-copy"') && contact.includes('aria-label="주소 복사"'), 'Missing accessible copy button');
assert(!/mailto:|메일 앱으로 열기/i.test(about), 'About contact must be plain text');
assert(contact.includes('role="status"'), 'Missing copy feedback');
// The same heading IDs must be usable as language destinations on both pages.
for (const [file, targets] of [[contactPage, ['profile-title', 'approach']], ['learning/index.html', ['jungle-title', 'learning-title']]]) {
  for (const lang of ['', 'en/']) {
    const notes = [...content.get(lang + file).matchAll(/<section\b([^>]*\baria-labelledby="([^"]+)"[^>]*)>/g)];
    assert.deepEqual(notes.map(([, attrs, heading]) => attrs.match(/\bid="([^"]+)"/)?.[1] || heading), targets);
    for (const id of targets) assert(ids.get(lang + file).has(id), 'Missing language destination: ' + id);
  }
}
const compact = '(max-width: 850px), (max-height: 480px)';
assert(content.get('assets/site.js').includes("matchMedia('" + compact + "')"));
assert(content.get('assets/styles.css').includes('@media ' + compact + ' {'), 'Keep the short-window contents menu in sync.');

const learningMain = learning.match(/<main\b[^>]*>([\s\S]*?)<\/main>/)?.[1];
assert(learningMain?.includes('AI Helpdesk 개발 노트'), 'Missing Helpdesk notes in the learning section.');
const jungle = learningMain.match(/<section\b[^>]*aria-labelledby="jungle-title"[^>]*>([\s\S]*?)<\/section>/)?.[1];
assert(jungle?.includes('<h2 id="jungle-title">크래프톤 정글 개발 학습 기록</h2>'), 'Missing Jungle learning heading.');
const jungleLinks = [...jungle.matchAll(/<a\b[^>]*\bhref="([^"]+)"/g)].map(([, href]) => href);
assert.deepEqual(jungleLinks, [journalHome], 'Link to the blog home once in the Jungle learning section.');
assert(!learningMain.includes('https://hyungminyoon1.github.io/web-lab/'), 'Keep the gallery link in the project navigation and footer.');
const projectIds = [...projects.matchAll(/<article class="project-row" data-project="([^"]+)">/g)].map(match => match[1]);
assert.deepEqual(projectIds, ['nodease', 'storeops', 'hmmwv', 'web-lab'], 'Project list must follow the case-study order.');
const demos = { hmmwv: hmmwvResultsSite, 'web-lab': webLabSite };
const resultSections = { nodease: 'retrieval', storeops: 'verification', hmmwv: 'results' };
for (const project of projectIds) {
  const card = projects.match(new RegExp('<article class="project-row" data-project="' + project + '">([\\s\\S]*?)</article>'))?.[1];
  const link = card?.match(/<a class="project-summary"[^>]*>([\s\S]*?)<\/a>/)?.[0];
  assert(link?.includes(`href="/projects/${project}/"`) && link.includes('<img ') && link.includes('class="project-description"'), `Image and description must open ${project}`);
  assert(link.split('>')[0].includes('id="' + project + '-name"'), 'Return anchor must start at the full card: ' + project);
  assert(link.includes('<h2 id="' + project + '-title">'), 'Project title must be a level-two heading: ' + project);
  assert(link.includes('aria-labelledby="' + project + '-title ' + project + '-read"') && link.includes('id="' + project + '-read"'),
    'Card must have an accessible name: ' + project);
  assert(project === 'storeops' ? card.includes('GitHub 저장소 비공개') && !card.includes('https://github.com/') : card.includes('https://github.com/'));

  const actions = card.slice(card.indexOf(link) + link.length);
  const demoLinks = [...actions.matchAll(/<a\b[^>]*href="([^"]+)"[^>]*>/g)]
    .filter(([, href]) => !href.startsWith('https://github.com/'));
  assert.deepEqual(demoLinks.map(([, href]) => href), demos[project] ? [demos[project]] : [],
    'Check the service link next to the repository: ' + project);
  for (const [tag] of demoLinks) {
    assert(tag.includes('target="_blank"') && tag.includes('rel="noopener noreferrer"') && tag.includes('새 탭'));
  }

  const study = content.get('projects/' + project + '/index.html');
  if (resultSections[project]) {
    const result = study.match(/<dt>검증 결과<\/dt>\s*<dd>([\s\S]*?)<\/dd>/)?.[1];
    assert(result?.includes('href="#' + resultSections[project] + '"'), 'Missing result link in the summary: ' + project);
  }
  const projectNav = study.match(/<nav class="case-bottom"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert(projectNav?.includes(`href="/projects/#${project}-name"`), `Return link must lead to the ${project} card`);
  assert(projectNav.includes('href="#main"'), 'Missing back-to-top link: ' + project);
  const breadcrumb = study.match(/<div class="breadcrumb">([\s\S]*?)<\/div>/)?.[1];
  assert(breadcrumb?.includes(`href="/projects/#${project}-name"`), 'Breadcrumb and bottom link must return to the same card: ' + project);
  const toc = study.match(/<nav class="case-toc"[^>]*>([\s\S]*?)<\/nav>/)?.[1];
  assert(toc?.includes('<details open>') && toc.includes('<summary>이 글의 목차</summary>'), 'Missing accessible case contents: ' + project);
  const destinations = [...toc.matchAll(/href="#([^"]+)"/g)].map(match => match[1]);
  const sections = [...study.matchAll(/<section class="case-section" id="([^"]+)"/g)].map(match => match[1]);
  assert(sections.length > 0);
  const shareable = [...study.matchAll(/<section class="case-section" id="([^"]+)">\s*(?:<span class="section-title-index">[^<]+<\/span>\s*)?<h2>[^<]+<\/h2>/g)];
  assert.deepEqual(shareable.map(([, id]) => id), sections, 'Each section link needs a titled destination: ' + project);
  assert.deepEqual(destinations, sections, 'Contents must reach each section in reading order: ' + project);

  const pageUrl = new URL('/projects/' + project + '/', siteOrigin);
  const imageTag = link.match(/<img\b[^>]+>/)[0];
  const image = {};
  for (const [, name, value] of imageTag.matchAll(/\b(src|width|height|srcset|sizes|loading)="([^"]+)"/g)) {
    image[name] = value;
  }
  const thumbnail = image.src.replace(/\.png$/, '-thumb.webp');
  if (project === 'hmmwv' || project === 'web-lab') {
    const base = path.parse(image.src).name;
    verifyWebpSources(link, base, base + '-thumb', 480, image.width);
    verifyWebpSources(study, base, base + '-thumb', 480, image.width);
    assert.equal(image.loading, 'lazy', 'Missing lazy loading: ' + project);
    assert(study.includes('class="figure-image" href="' + image.src + '"'), 'Keep the full PNG available: ' + project);
  }
  const coverLink = coverLinks.find(match => match[1] === pageUrl.pathname);
  if (coverLink) {
    assert(coverLink[2].includes('src="' + thumbnail + '"'), 'Missing cover thumbnail for ' + project);
  }
  verifySharePreview(study, pageUrl, 'article', image);
}
assert(!['203.3', '42.4', '24.5%', '86.3%', '32개'].some(value => projects.includes(value)), 'Keep test results in the case studies');
const nodease = content.get('projects/nodease/index.html');
verifyWebpSources(nodease, 'nodease-workflow', 'nodease-workflow-card', 960, 1680);
assert(nodease.includes('class="figure-image" href="/assets/nodease-workflow.png"'), 'Keep the full Nodease screenshot available.');
assert.equal((nodease.match(/<figure class="process-diagram"/g) || []).length, 3);
for (const caption of ['nodease-structure-title', 'nodease-version-title', 'nodease-search-title']) assert(nodease.includes(`id="${caption}"`));
for (const value of ['203.3ms', '42.4ms', '20회', '합성 지연', '31문항']) assert(nodease.includes(value));
const storeops = content.get('projects/storeops/index.html');
assert.equal((storeops.match(/<figure class="process-diagram"/g) || []).length, 2);
for (const value of ['storeops-approval-title', 'storeops-outcome-title', 'OUTCOME_UNKNOWN', '자동 재실행 차단', '검사 통과 후 실행']) assert(storeops.includes(value));
for (const value of ['단일 프로세스', '32개', '자동 재시도 0회', '현재는 운영 중지']) assert(storeops.includes(value));
const readme = await readFile(path.join(root, 'README.md'), 'utf8');
assert(readme.includes('](' + siteOrigin + '/en/)'), 'Link the English portfolio from the README.');
assert(readme.includes('](' + hmmwvResultsSite + ')'), 'README must link to the HMMWV experiment site.');
const hmmwv = content.get('projects/hmmwv/index.html');
verifyWebpSources(hmmwv, 'hmmwv-manual-cover', 'hmmwv-manual-cover-small', 476, 918);
assert(hmmwv.includes('class="figure-image" href="/assets/hmmwv-manual-cover.png"'), 'Keep the full manual cover available.');
const experimentLink = hmmwv.match(/<div class="case-heading">[\s\S]*?<div class="repo-access">([\s\S]*?)<\/div>/)?.[1];
assert(experimentLink?.includes('href="' + hmmwvResultsSite + '"') && experimentLink.includes('실험 결과 보기')
  && experimentLink.includes('href="https://github.com/HyungminYoon1/hmmwv-rag-experiment"'),
  'Offer experiment results and source code together at the start of the HMMWV article.');
const comparison = hmmwv.match(/<section class="case-section" id="results">([\s\S]*?)<\/section>/)?.[1];
assert(comparison?.includes('href="' + hmmwvResultsSite + '"'), 'Missing experiment site at the HMMWV comparison');
assert.equal((hmmwv.match(/<figure class="process-diagram"/g) || []).length, 3);
for (const caption of ['hmmwv-comparison-title', 'hmmwv-pipeline-title', 'hmmwv-evaluation-title']) assert(hmmwv.includes(`id="${caption}"`));
for (const value of ['60문항 × 2조건 × 3회차 = 360개 요청', '첫 회차 120개 답변', '모범답안', '외부 정비 전문가의 독립 검증', '833쪽', '8,344개 청크', '최대 500토큰']) assert(hmmwv.includes(value));
for (const value of ['47문항', '24.5%', '86.3%', '26.6%', '80.0%', '답변을 확인한 뒤', 'AI로 검토']) assert(hmmwv.includes(value));
assert.equal((hmmwv.match(/<dl class="metric-definitions">/g) || []).length, 1, 'Explain evaluation metrics once.');
assert(hmmwv.indexOf('<dl class="metric-definitions">') < hmmwv.indexOf('<div class="comparison-panel">'), 'Explain metrics before showing their results.');
const lab = content.get('projects/web-lab/index.html');
const testing = lab.match(/<section class="case-section" id="testing">([\s\S]*?)<\/section>/)?.[1];
for (const [url, label] of labApps) {
  const links = [...testing.matchAll(/<a\b([^>]*)>([^<]*)<\/a>/g)].filter(([, attrs]) => attrs.includes('href="' + url + '"'));
  assert.equal(links.length, 1, 'Link to each featured app once: ' + label);
  const [, attrs, text] = links[0];
  assert.equal(text, label);
  assert(attrs.includes('target="_blank"') && attrs.includes('rel="noopener noreferrer"') && attrs.includes('새 탭'));
}
const summary = JSON.parse(content.get('evidence/storeops-summary.json'));
assert.equal(summary.original_verification_date, '2026-08-20');
assert.equal(summary.source.sha256.length, 64);
const englishSummary = JSON.parse(content.get('en/evidence/storeops-summary.json'));
for (const field of ['summary_created_on', 'original_verification_date', 'source']) {
  assert.deepEqual(englishSummary[field], summary[field]);
}
assert.equal(englishSummary.cases.length, summary.cases.length);
assert.equal(englishSummary.excluded_claims.length, summary.excluded_claims.length);
assert(!/[가-힣]/.test(JSON.stringify(englishSummary)));

async function listFiles(directory, prefix = '') {
  const found = [];
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix + entry.name;
    if (entry.isDirectory()) found.push(...await listFiles(path.join(directory, entry.name), relative + '/'));
    else { assert(entry.isFile(), `Unexpected non-regular build entry: ${relative}`); found.push(relative); }
  }
  return found;
}
const builtFiles = await listFiles(path.join(root, 'dist'));
assert.deepEqual(builtFiles.sort(), [...publicFiles].sort(), 'Build must contain exactly the selected public files.');
for (const file of publicFiles) {
  assert((await readFile(path.join(root, 'dist', file))).equals(buffers.get(file)), `Stale build: ${file}`);
}

const urlFlag = process.argv.find(arg => arg.startsWith('--url='));
let httpChecks = 0;
if (urlFlag) {
  const base = new URL(urlFlag.slice('--url='.length));
  assert.equal(base.hostname, '127.0.0.1', 'Verification only accepts the loopback preview.');
  for (const file of publicFiles.filter(file => file !== '.nojekyll')) {
    const response = await fetch(new URL(file, base));
    assert.equal(response.status, 200, `HTTP response: ${file}`);
    assert(Buffer.from(await response.arrayBuffer()).equals(buffers.get(file)), `HTTP content: ${file}`);
    if (/\.(?:png|webp)$/.test(file)) assert(response.headers.get('content-type')?.startsWith('image/' + file.split('.').pop()));
    if (file === 'sitemap.xml') assert(response.headers.get('content-type')?.startsWith('application/xml'));
    httpChecks += 1;
  }
  for (const privatePath of ['.git/config', '.env', 'README.md', 'package.json', 'docs/evidence.md', '.local/', 'output/']) {
    const response = await fetch(new URL(privatePath, base));
    assert.equal(response.status, 404, `Non-public file available: ${privatePath}`);
    httpChecks += 1;
  }
  const missing = await fetch(new URL('/projects/not-found/', base), { redirect: 'error' });
  assert.equal(missing.status, 404);
  assert(missing.headers.get('content-type')?.startsWith('text/html'));
  assert(Buffer.from(await missing.arrayBuffer()).equals(buffers.get('404.html')));
  httpChecks += 1;
  const rejected = await fetch(base, { method: 'POST' });
  assert.equal(rejected.status, 405);
  httpChecks += 1;
}
console.log(JSON.stringify({ status: 'PASS', htmlPages: htmlFiles.length, publicFiles: publicFiles.length,
  localLinks, externalReferences: externalLinks, httpChecks, privacyPatternScan: 'PASS',
  actualProjectTestsRerun: false, verificationScope: 'Portfolio content and selected files' }, null, 2));
