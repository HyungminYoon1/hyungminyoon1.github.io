// Each view is also an ordinary static page for direct visits and links.
const english = document.documentElement.lang === 'en';
const prefix = english ? '/en' : '';
const koreanQuery = !english && new URLSearchParams(location.search).get('lang') === 'ko' ? '?lang=ko' : '';
const routes = new Set(['/', '/about/', '/projects/', '/learning/', '/projects/nodease/', '/projects/storeops/', '/projects/hmmwv/', '/projects/web-lab/'].map(path => prefix + path));
const previousSections = new Map([
  ['#intro', '/about/'], ['#projects', '/projects/'], ['#cases', '/projects/'],
  ['#learning', '/learning/'], ['#approach', '/about/#approach'],
]);

function pagePath(pathname) {
  return pathname.replace(/\/index\.html$/, '/');
}

function destination(url) {
  const path = pagePath(url.pathname);
  const previous = path === prefix + '/' && previousSections.get(url.hash);
  if (!previous) return url;
  const target = new URL(prefix + previous, url);
  target.search = koreanQuery;
  return target;
}

// Carry an explicit Korean choice on portfolio links, including links opened in a new tab.
// Leave assets, downloads, WEB LAB and fragment-only links alone.
function keepLanguage(root) {
  if (!koreanQuery) return;
  for (const link of root.querySelectorAll('a[href^="/"]:not([hreflang])')) {
    if (routes.has(link.pathname)) link.search = koreanQuery;
  }
}

// Several cards can fit on a tall screen. Keep the destination of a jump, even when
// the bottom of the page prevents the browser from aligning it under the header.
function visibleProjectId(anchor) {
  if (window.scrollY <= 1) return '';
  const root = document.documentElement;
  const cards = document.querySelectorAll('.project-summary');
  const top = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
  if (Math.ceil(window.scrollY + root.clientHeight) >= root.scrollHeight) {
    if (anchor?.matches('.project-summary') && anchor.getBoundingClientRect().top >= top - 1) return anchor.id;
    return cards[cards.length - 1]?.id || '';
  }

  const center = (top + root.clientHeight) / 2;
  let id = '', nearest = Infinity;
  for (const card of cards) {
    const rect = card.getBoundingClientRect();
    if (Math.abs(rect.top - top) <= 1) return card.id;
    const distance = Math.abs((rect.top + rect.bottom) / 2 - center);
    if (distance < nearest) {
      nearest = distance;
      id = card.id;
    }
  }
  return id;
}

// The profile and learning notes have no contents menu. Use their existing
// bilingual headings, and drop a previous fragment when the reader returns to the top.
function visibleNoteId(anchor) {
  if (window.scrollY <= 1) return '';
  const root = document.documentElement;
  const notes = [...document.querySelectorAll('main > section[aria-labelledby]')];
  const end = Math.ceil(window.scrollY + root.clientHeight) >= root.scrollHeight;
  const top = parseFloat(getComputedStyle(root).scrollPaddingTop) || 0;
  // The first heading can be aligned or clamped while the second is also visible.
  if (anchor && notes.some(note => note.id === anchor.id || note.getAttribute('aria-labelledby') === anchor.id)) {
    const offset = anchor.getBoundingClientRect().top - top;
    if (Math.abs(offset) <= 1 || (end && offset > 0)) return anchor.id;
  }
  const line = Math.max(top + 1, root.clientHeight / 3);
  const note = end ? notes.at(-1) : notes.findLast(section => section.getBoundingClientRect().top <= line);
  return note?.id || note?.getAttribute('aria-labelledby') || '';
}

function syncLanguageSwitch() {
  const link = document.querySelector('.language-switch');
  if (!link) return;
  const alternate = document.querySelector('link[rel="alternate"][hreflang="' + link.hreflang + '"]');
  if (!alternate) return;
  const target = new URL(alternate.href);
  // A reader can scroll away from a deep link without changing the address bar.
  const current = document.querySelector('.case-toc a[aria-current="location"]');
  const anchor = document.getElementById(location.hash.slice(1));
  const view = document.body.dataset.view;
  if (view === 'projects') target.hash = visibleProjectId(anchor);
  else if (view === 'about' || view === 'learning') target.hash = visibleNoteId(anchor);
  else if (current) target.hash = current.hash;
  else if (anchor && !anchor.matches('.case-section')) target.hash = location.hash;
  if (link.href !== target.href) link.href = target.href;
  return target.hash.slice(1);
}

let coverLifetime;

function setUpCover(main) {
  coverLifetime?.abort();
  coverLifetime = undefined;
  const control = main.querySelector('.motion-control');
  if (!control) return;
  const lifetime = new AbortController();
  coverLifetime = lifetime;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let session;

  async function applyPreference() {
    session?.abort();
    control.hidden = true;
    main.removeAttribute('data-motion');
    if (reduced.matches) return;
    const current = new AbortController();
    session = current;
    try {
      const { mountCover } = await import('/assets/cover-motion.js');
      if (!current.signal.aborted) mountCover(main, current.signal);
    } catch {
      current.abort();
    }
  }

  reduced.addEventListener('change', applyPreference, { signal: lifetime.signal });
  lifetime.signal.addEventListener('abort', () => session?.abort(), { once: true });
  applyPreference();
}

const initial = destination(new URL(location.href));
if (initial.href !== location.href) {
  location.replace(initial);
} else {
  keepLanguage(document);
  setUpCover(document.querySelector('main'));
  enableNavigation();
  syncLanguageSwitch();
}

// WebKit can skip implicit links after Copy or Back. The footer survives view changes.
function setFooterTabOrder(explicit) {
  for (const link of document.querySelectorAll('.site-footer a')) {
    if (explicit) link.tabIndex = 0;
    else link.removeAttribute('tabindex');
  }
}

function setUpContact(main) {
  const contact = main.querySelector('.profile-contact');
  setFooterTabOrder(Boolean(contact));
  if (!contact) return;
  const address = contact.querySelector('.contact-address');
  const button = contact.querySelector('.contact-copy');
  const status = contact.querySelector('.contact-status');
  let copying = false;
  let feedbackTimer;
  button.hidden = false;
  button.addEventListener('click', async () => {
    if (copying) return;
    copying = true;
    clearTimeout(feedbackTimer);
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(address.textContent.trim());
      status.textContent = english ? 'Copied' : '복사됨';
      feedbackTimer = setTimeout(() => { status.textContent = ''; }, 2000);
    } catch {
      if (!contact.isConnected) return;
      window.getSelection()?.selectAllChildren(address);
      status.textContent = english ? 'Please copy the selected address.' : '주소를 직접 복사해 주세요.';
    } finally {
      copying = false;
    }
  });
}

function addSectionCopy(section) {
  const heading = section.querySelector('h2');
  if (!heading) return;
  const row = document.createElement('div');
  row.className = 'section-heading';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'section-copy';
  button.title = english ? 'Copy section link' : '이 절 링크 복사';
  const title = heading.textContent.trim();
  button.setAttribute('aria-label', english ? 'Copy link to ' + title : title + ' 링크 복사');
  button.innerHTML = '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round">' +
    '<path d="M9 15l6-6M10 6l2-2a5.66 5.66 0 0 1 8 8l-2 2M14 18l-2 2a5.66 5.66 0 0 1-8-8l2-2"/></svg>';
  const status = document.createElement('span');
  status.className = 'section-copy-status';
  status.setAttribute('role', 'status');
  heading.before(row);
  row.append(heading, button, status);

  let timer, copying = false;
  button.addEventListener('click', async () => {
    if (copying) return;
    copying = true;
    // Share just this section and any explicit language choice, without referral parameters.
    const url = new URL(pagePath(location.pathname) + koreanQuery, location.origin);
    url.hash = section.id;
    clearTimeout(timer);
    status.classList.remove('below');
    status.textContent = '';
    try {
      await navigator.clipboard.writeText(url.href);
      status.textContent = english ? 'Link copied' : '링크 복사됨';
    } catch {
      if (!button.isConnected) return;
      const field = document.createElement('input');
      field.className = 'section-url';
      field.readOnly = true;
      field.value = url.href;
      field.setAttribute('aria-label', english ? 'Copy this section URL' : '이 절의 주소를 직접 복사해 주세요');
      row.after(field);
      field.addEventListener('blur', () => field.remove(), { once: true });
      field.addEventListener('keydown', event => {
        if (event.key === 'Escape') button.focus({ preventScroll: true });
      });
      field.focus({ preventScroll: true });
      field.select();
      field.scrollIntoView({ block: 'nearest', inline: 'nearest', behavior: 'instant' });
      status.textContent = english ? 'Copy manually' : '직접 복사해 주세요';
    } finally {
      copying = false;
    }
    // Use the gap under the heading if the sticky header or compact contents covers the label.
    const header = document.querySelector('.site-header');
    const summary = section.closest('.case-layout').querySelector('.case-toc summary');
    const edge = Math.max(header.getBoundingClientRect().bottom, summary.getBoundingClientRect().bottom);
    if (status.getBoundingClientRect().top < edge) status.classList.add('below');
    timer = setTimeout(() => { status.textContent = ''; }, 2200);
  });
}

function enableCaseContents() {
  const compact = matchMedia('(max-width: 850px), (max-height: 480px)');
  let menu;
  let menuTitle;
  let sections = [];
  let activeLink;
  let readingLine = 0;
  let anchorTop, layoutWidth, spot, projectId;
  let requestedSection, resizeFrame, lastScrollTop;
  const blocks = 'p, h2, h3, li, tr, figure, .callout, .section-title-index';

  function syncMenuTitle() {
    const summary = menu.querySelector('summary');
    const title = activeLink && !menu.open
      ? (english ? 'Contents · ' : '목차 · ') + activeLink.textContent.replace(/\s+/g, ' ').trim()
      : menuTitle;
    if (summary.textContent !== title) summary.textContent = title;
  }

  // Keep a point within the paragraph, diagram or table row under the sticky controls.
  // A pixel offset alone goes stale when text wraps and diagrams change direction.
  function captureSpot(section) {
    const { left, width } = section.getBoundingClientRect();
    const hit = document.elementFromPoint(left + width / 2, anchorTop);
    const item = hit?.closest(blocks);
    const block = item && section.contains(item) ? item : section;
    const { top, height } = block.getBoundingClientRect();
    const fraction = Math.max(0, Math.min(1, (anchorTop - top) / height));
    return { section, block, fraction };
  }

  function alignBlock(block, fraction) {
    const { top, height } = block.getBoundingClientRect();
    window.scrollBy({ top: top + height * fraction - anchorTop, behavior: 'instant' });
  }

  // Only keep a section ID and block index in history, never DOM nodes or article text.
  function readingPosition() {
    // A link can be activated before the last scroll event is delivered.
    markReadingPosition();
    const top = window.scrollY;
    if (projectId) return { top, width: layoutWidth, projectId };
    if (!spot) return { top };
    const { section, block, fraction } = spot;
    const index = [...section.querySelectorAll(blocks)].indexOf(block);
    return { top, width: layoutWidth, section: section.id, index, fraction };
  }

  function centerProject(id) {
    const card = document.getElementById(id);
    if (card?.matches('.project-summary')) card.scrollIntoView({ block: 'center', behavior: 'instant' });
  }

  function restorePosition(position) {
    if (!Number.isFinite(position?.top)) return false;
    const section = sections.find(item => item.section.id === position.section)?.section;
    if (position.projectId && position.width !== layoutWidth && document.body.dataset.view === 'projects') {
      centerProject(position.projectId);
    } else if (section && position.width !== layoutWidth && Number.isFinite(position.fraction)) {
      const block = section.querySelectorAll(blocks)[position.index];
      alignBlock(block ?? section, position.fraction);
    } else {
      window.scrollTo({ top: position.top, behavior: 'instant' });
    }
    markReadingPosition(position.section || '');
    return true;
  }

  function focusReadingPosition() {
    if (!spot) return false;
    // Resume keyboard navigation at the visible heading or text, not the start of main.
    const { section, block } = spot;
    const heading = section.querySelector('h2');
    let target = heading;
    if (heading.getBoundingClientRect().bottom < anchorTop) {
      target = block === section
        ? [...section.querySelectorAll(blocks)].find(item => item.getBoundingClientRect().bottom >= anchorTop)
        : block;
    }
    if (!target) return false;
    // WebKit otherwise skips ordinary links after a programmatically focused paragraph.
    for (const link of section.querySelectorAll('a[href]:not([tabindex])')) link.tabIndex = 0;
    target.tabIndex = -1;
    target.focus({ preventScroll: true });
    return true;
  }

  function markReadingPosition(jumpId) {
    if (resizeFrame && typeof jumpId !== 'string') return;
    const root = document.documentElement;
    if (!sections.length) {
      // The resize event can follow a scroll in the new layout. Keep the old card until then.
      const view = document.body.dataset.view;
      if (view === 'projects' && layoutWidth === root.clientWidth) projectId = syncLanguageSwitch();
      else if (view === 'about' || view === 'learning') syncLanguageSwitch();
      return;
    }
    if (typeof jumpId === 'string') {
      requestedSection = sections.find(item => item.section.id === jumpId);
    } else if (window.scrollY < lastScrollTop - 1) {
      // Moving back up ends the jump, even when the entire first section is still visible.
      requestedSection = undefined;
    }
    lastScrollTop = window.scrollY;
    // Several headings can share the last possible scroll position. Keep an explicit
    // jump while clamped there, but let ordinary scrolling reach the final section.
    const atEnd = Math.ceil(window.scrollY + root.clientHeight) >= root.scrollHeight;
    const pinned = atEnd && requestedSection && requestedSection.section.getBoundingClientRect().top >= anchorTop - 1;
    const current = pinned ? requestedSection
      : atEnd && window.scrollY > 0 ? sections.at(-1)
      : sections.findLast(({ section }) => section.getBoundingClientRect().top <= readingLine);
    // Some engines scroll to fit the new viewport before dispatching resize.
    if (root.clientWidth === layoutWidth) spot = current && captureSpot(current.section);
    const link = current?.link;
    if (link === activeLink) return;
    activeLink?.removeAttribute('aria-current');
    link?.setAttribute('aria-current', 'location');
    activeLink = link;
    syncMenuTitle();
    syncLanguageSwitch();
  }

  function measureReadingLine() {
    if (!sections.length) {
      const width = document.documentElement.clientWidth;
      if (projectId && layoutWidth !== width) centerProject(projectId);
      layoutWidth = width;
      return markReadingPosition();
    }
    // Read the upper third, including anchors below the sticky header and compact menu.
    const padding = getComputedStyle(document.documentElement).scrollPaddingTop;
    const margin = getComputedStyle(sections[0].section).scrollMarginTop;
    const previousTop = anchorTop;
    anchorTop = (parseFloat(padding) || 0) + (parseFloat(margin) || 0);
    const root = document.documentElement;
    readingLine = Math.max(anchorTop + 1, root.clientHeight / 3);
    // Toolbar height changes matter only if the contents menu changes layout.
    if (spot && (layoutWidth !== root.clientWidth || previousTop !== anchorTop)) alignBlock(spot.block, spot.fraction);
    layoutWidth = root.clientWidth;
    markReadingPosition();
  }

  function syncLayout() {
    if (menu) menu.open = !compact.matches;
  }

  function dismiss(event) {
    if (!compact.matches || !menu?.open) return;
    if (!menu.contains(event.target) || (event.type === 'click' && event.target.closest('a[href]'))) {
      menu.open = false;
    }
  }

  compact.addEventListener('change', syncLayout);
  window.addEventListener('popstate', syncLayout);
  // WebKit can run the deferred script before the stylesheet supplies the anchor offsets.
  window.addEventListener('pageshow', measureReadingLine);
  window.addEventListener('scroll', markReadingPosition, { passive: true });
  window.addEventListener('resize', () => {
    // On rotation WebKit may not lay out the narrower document until the next paint.
    cancelAnimationFrame(resizeFrame);
    const update = () => {
      resizeFrame = undefined;
      measureReadingLine();
    };
    resizeFrame = requestAnimationFrame(() => {
      if (document.documentElement.clientWidth > window.innerWidth) resizeFrame = requestAnimationFrame(update);
      else update();
    });
  });
  document.addEventListener('click', dismiss);
  // A touch may focus the main landmark before its click reaches the selected link.
  document.addEventListener('keyup', event => {
    if (event.key === 'Tab') dismiss(event);
  });
  document.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || !compact.matches || !menu?.open) return;
    menu.open = false;
    menu.querySelector('summary').focus({ preventScroll: true });
    event.preventDefault();
  });

  function setCaseContents(main) {
    menu = main.querySelector('.case-toc details');
    activeLink = undefined;
    spot = undefined;
    projectId = undefined;
    layoutWidth = document.documentElement.clientWidth;
    sections = menu ? Array.from(menu.querySelectorAll('a[href^="#"]'), link => ({
      link, section: document.getElementById(link.hash.slice(1)),
    })) : [];
    lastScrollTop = 0;
    requestedSection = sections.find(item => item.link.hash === location.hash);
    if (!menu) return markReadingPosition();
    for (const { section } of sections) addSectionCopy(section);
    menuTitle = menu.querySelector('summary').textContent;
    menu.closest('.case-toc').classList.add('compact-ready');
    syncLayout();
    measureReadingLine();
    menu.addEventListener('toggle', event => {
      if (event.currentTarget !== menu) return;
      syncMenuTitle();
      if (!compact.matches || !menu.open) return;
      if (menu.querySelector('ol').getBoundingClientRect().bottom > document.documentElement.clientHeight) {
        const headerBottom = document.querySelector('.site-header').getBoundingClientRect().bottom;
        window.scrollBy({ top: menu.getBoundingClientRect().top - headerBottom, behavior: 'instant' });
      }
    });
  }

  return { setCaseContents, readingPosition, restorePosition, focusReadingPosition, markReadingPosition };
}

function enableNavigation() {
  const { setCaseContents, readingPosition, restorePosition, focusReadingPosition, markReadingPosition } = enableCaseContents();
  const initialMain = document.querySelector('main');
  setCaseContents(initialMain);
  setUpContact(initialMain);
  let displayed = pagePath(location.pathname);
  let pending;
  const positions = new Map();
  const returnLinks = '.cover-projects a, a.project-summary, .case-brief a[href^="#"], .case-bottom a, .about-profile .text-link, .site-footer a';
  let sequence = 0;
  let entry = currentEntry();
  history.scrollRestoration = 'manual';

  function currentEntry() {
    if (!history.state?.portfolioEntry) {
      history.replaceState({ ...history.state, portfolioEntry: performance.timeOrigin + '/' + (++sequence) }, '');
    }
    return history.state.portfolioEntry;
  }

  function linkPosition(link) {
    return { path: link.pathname + link.hash, top: link.getBoundingClientRect().top };
  }

  function restoreLink(selector, position) {
    if (!position) return false;
    const link = [...document.querySelectorAll(selector)].find(item => item.pathname + item.hash === position.path);
    if (!link) return false;
    if (link.closest('.site-footer')) setFooterTabOrder(true);
    link.focus({ preventScroll: true });
    const bounds = link.getBoundingClientRect();
    // After a rotation the old position can be outside the viewport.
    if (position.top >= innerHeight || position.top + bounds.height <= 0) {
      link.scrollIntoView({ block: 'center', behavior: 'instant' });
    } else {
      window.scrollBy({ top: bounds.top - position.top, behavior: 'instant' });
    }
    return true;
  }

  function inView(element) {
    const bounds = element.getBoundingClientRect();
    const header = document.querySelector('.site-header').getBoundingClientRect();
    return bounds.top >= header.bottom - 1 && bounds.bottom <= innerHeight + 1;
  }

  function navigationSource(link) {
    // The sticky contents link can share a destination with the project summary.
    if (link.closest('.case-toc')) return { tocHash: link.hash, scrollY: window.scrollY };
    // The breadcrumb and bottom link share a destination but have different focus targets.
    if (link.closest('.breadcrumb')) return { ...linkPosition(link), breadcrumb: true };
    return link.matches(returnLinks) ? linkPosition(link) : null;
  }

  function restoreNavigationLink() {
    // Older history entries stored their source card under portfolioCard.
    const source = history.state?.portfolioReturnLink ?? history.state?.portfolioCard;
    if (!source?.tocHash) return restoreLink(source?.breadcrumb ? '.breadcrumb a' : returnLinks, source);

    const menu = document.querySelector('.case-toc details');
    if (!menu) return false;
    const target = menu.open
      ? [...menu.querySelectorAll('a')].find(link => link.hash === source.tocHash)
      : menu.querySelector('summary');
    if (!target) return false;
    restorePosition(history.state.portfolioPosition ?? { top: source.scrollY });
    if (!inView(target)) target.scrollIntoView({ block: 'center', behavior: 'instant' });
    target.focus({ preventScroll: true });
    return true;
  }

  function activateEntry(url, fromHistory, main) {
    if (!fromHistory && url.href !== location.href) history.pushState(null, '', url);
    entry = currentEntry();
    syncLanguageSwitch();
    if (fromHistory && restoreNavigationLink()) return;
    main?.focus({ preventScroll: true });
    const anchor = document.getElementById(url.hash.slice(1));
    const heading = anchor?.matches('.case-section, .about-note') && anchor.querySelector('h2');
    const previous = positions.get(entry) ?? history.state?.portfolioPosition ?? { top: history.state?.portfolioScrollY };
    if (fromHistory && restorePosition(previous)) {
      // Forward can revisit a section after the reader has scrolled past its heading.
      if (focusReadingPosition() || !heading || !inView(heading)) return;
    } else if (anchor) {
      anchor.scrollIntoView({ behavior: 'instant' });
      markReadingPosition(anchor.id);
    } else {
      window.scrollTo({ top: 0, behavior: 'instant' });
      return;
    }
    if (heading) {
      heading.tabIndex = -1;
      heading.focus({ preventScroll: true });
    } else {
      const focusTarget = anchor.hasAttribute('tabindex') ? anchor : anchor.closest('a[href]');
      focusTarget?.focus({ preventScroll: true });
    }
  }

  function rememberDeparture(link) {
    const position = readingPosition();
    positions.set(entry, position);
    if (!link) return;
    // A new departure supersedes any older card, table of contents or image return target.
    const { portfolioCard, portfolioScrollY, portfolioFigure, ...state } = history.state || {};
    history.replaceState({ ...state, portfolioReturnLink: navigationSource(link), portfolioPosition: position }, '');
  }

  async function navigate(url, fromHistory, link) {
    pending?.abort();
    const path = pagePath(url.pathname);
    rememberDeparture(url.href !== location.href ? link : null);
    if (displayed === path) {
      activateEntry(url, fromHistory);
      return;
    }

    const request = new AbortController();
    pending = request;
    try {
      const response = await fetch(path, {
        signal: request.signal, mode: 'same-origin', credentials: 'omit', redirect: 'error',
      });
      if (!response.ok || !response.headers.get('content-type')?.includes('text/html')) {
        throw new Error('Unavailable portfolio page');
      }
      const next = new DOMParser().parseFromString(await response.text(), 'text/html');
      const main = next.querySelector('main#main');
      if (!main || !next.body.dataset.view || next.documentElement.lang !== document.documentElement.lang) throw new Error('Missing portfolio content');
      if (request.signal.aborted) return;

      document.title = next.title;
      const pageMetadata = 'meta[name="description"], meta[property^="og:"], link[rel="alternate"]';
      for (const tag of document.head.querySelectorAll(pageMetadata)) tag.remove();
      document.head.append(...next.head.querySelectorAll(pageMetadata));
      document.body.dataset.view = next.body.dataset.view;
      if (next.body.dataset.project) document.body.dataset.project = next.body.dataset.project;
      else delete document.body.dataset.project;
      for (const link of document.querySelectorAll('.brand, .site-nav a')) {
        const current = next.querySelector('.site-header a[href="' + link.pathname + '"]')?.getAttribute('aria-current');
        if (current) link.setAttribute('aria-current', current);
        else link.removeAttribute('aria-current');
      }
      keepLanguage(main);
      document.querySelector('main').replaceWith(main);
      setUpCover(main);
      setCaseContents(main);
      setUpContact(main);
      displayed = path;
      activateEntry(url, fromHistory, main);
    } catch {
      if (!request.signal.aborted) {
        if (fromHistory) location.reload();
        else location.assign(url);
      }
    }
  }

  // Back can leave a translated article without a link click. Save the settled
  // position on its own history entry while the document is still active.
  function saveReadingPosition() {
    const state = history.state;
    if (entry !== state?.portfolioEntry || displayed === prefix + '/') return;
    const position = readingPosition();
    positions.set(entry, position);
    try {
      history.replaceState({ ...state, portfolioPosition: position }, '');
    } catch {
      // Browsers can restrict history updates. Same-document navigation still has the map.
    }
  }

  if ('onscrollend' in document) {
    document.addEventListener('scrollend', saveReadingPosition);
  } else {
    let timer;
    window.addEventListener('scroll', () => {
      clearTimeout(timer);
      timer = setTimeout(saveReadingPosition, 150);
    }, { passive: true });
  }

  // The in-memory positions map is lost on reload. Keep only this tab's last entry and position.
  const reloadKey = 'portfolio:reading-position';
  window.addEventListener('pagehide', () => {
    if (displayed === prefix + '/' || entry !== history.state?.portfolioEntry) return;
    try {
      sessionStorage.setItem(reloadKey, JSON.stringify({ entry, ...readingPosition() }));
    } catch {
      // Navigation still works when the browser blocks storage.
    }
  });

  function restoreReloadPosition() {
    let saved;
    try {
      const value = sessionStorage.getItem(reloadKey);
      sessionStorage.removeItem(reloadKey);
      saved = JSON.parse(value);
    } catch {
      return;
    }
    if (saved?.entry === entry) restorePagePosition(saved);
  }

  function restorePagePosition(position, resumeReading = false) {
    const target = entry;
    function restore() {
      if (target !== entry) return;
      if (restorePosition(position) && resumeReading) focusReadingPosition();
    }
    // WebKit can still jump to the old fragment during the first frame after pageshow.
    if (location.hash) requestAnimationFrame(() => requestAnimationFrame(restore));
    else restore();
  }

  window.addEventListener('pageshow', event => {
    const navigation = performance.getEntriesByType('navigation')[0];
    const state = history.state || {};
    if (event.persisted || navigation?.type === 'back_forward') {
      // Forward can reopen the same image. Keep its return target until a new link is followed.
      if (restoreLink('a.figure-image', state.portfolioFigure) || restoreNavigationLink()) return;
      restorePagePosition(state.portfolioPosition ?? { top: state.portfolioScrollY }, true);
    } else if (navigation?.type === 'reload') {
      restoreReloadPosition();
    }
  });

  document.addEventListener('click', event => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
    const link = event.target.closest('a[href]');
    if (!link || link.target || link.hasAttribute('download') || link.origin !== location.origin) return;
    if (link.classList.contains('language-switch')) {
      // Focusing a sticky link can scroll the document. Save the destination before
      // measuring the reading position, which may update the language link itself.
      event.preventDefault();
      const target = link.href;
      pending?.abort();
      rememberDeparture(link);
      location.assign(target);
      return;
    }
    if (link.classList.contains('figure-image')) {
      // The original is a separate document. Keep the image's place in this history entry for Back.
      const portfolioFigure = linkPosition(link);
      history.replaceState({ ...history.state, portfolioFigure }, '');
      return;
    }
    const url = destination(new URL(link.href));
    const path = pagePath(url.pathname);
    // Fragment-only links inherit the current search string, including referral parameters.
    const sameDocument = url.hash && url.pathname === location.pathname && url.search === location.search;
    if (!routes.has(path) || (url.search !== koreanQuery && !sameDocument)) return;
    event.preventDefault();
    navigate(url, false, link);
  });

  window.addEventListener('popstate', () => {
    const url = destination(new URL(location.href));
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    navigate(url, true);
  });
}
