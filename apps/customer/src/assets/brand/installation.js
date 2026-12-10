/* Optional per-host PWA assets configured by the operator, never from public query/storage. */
(() => {
  const path = globalThis.__TAXI_CONFIG__?.brandAssetsPath;
  if (typeof path !== 'string' || !/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/.test(path)) return;
  for (const [rel, file] of [['manifest','manifest.webmanifest'],['icon','icon.svg'],['apple-touch-icon','apple-touch-icon.png']]) {
    const link=document.querySelector('link[rel="'+rel+'"]');
    if(link) link.href=path+'/'+file;
  }
})();
