/** Loads jewel.js, a classic script of its own, because Three.js is the heaviest part and the shop does not wait for it. */
type JewelScript = typeof import('./script.ts');
declare global { var catJewel: JewelScript | undefined }

/** Three.js needs WebGL 2. Asking first saves the download, and without it a still picture is shown. */
export function hasWebGL(): boolean {
  try { return document.createElement('canvas').getContext('webgl2') !== null; } catch { return false; }
}

export const loadJewel = (): Promise<JewelScript> => new Promise((resolve, reject) => {
  if (globalThis.catJewel) return resolve(globalThis.catJewel);
  const script = document.createElement('script');
  // The page names the script in a <link>, because tools/version-marks.mjs marks only addresses in such tags.
  script.src = document.querySelector<HTMLLinkElement>('link[rel="prefetch"][href*="jewel.js"]')!.href;
  script.onload = () => resolve(globalThis.catJewel!);
  script.onerror = () => { script.remove(); reject(new Error('jewel.js could not be loaded')); };
  document.head.append(script);
});
