// Only the original, language-neutral entry points load this before first paint.
// The English paths and explicit Korean links work even with storage disabled.
{
  const preferred = navigator.languages?.[0] || navigator.language || '';
  const url = new URL(location.href);
  const english = document.querySelector('link[rel="alternate"][hreflang="en"]');
  if (english && url.searchParams.get('lang') !== 'ko' && !/^ko(?:-|$)/i.test(preferred)) {
    url.pathname = new URL(english.href).pathname;
    location.replace(url);
  }
}
