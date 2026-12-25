/** Loads jewel.js, a classic script of its own, because Three.js is the heaviest part and the shop does not wait for it. */
type JewelScript = typeof import('./script.ts');
declare global { var catJewel: JewelScript | undefined }

/** Whether the bracelet can be drawn in 3D: the browser has WebGL 2, and a graphics chip does the work. In software one frame
 *  takes about a second, in which the page answers to nothing, so a still picture is shown there too. */
export function drawsIn3D(): boolean {
  const gl = document.createElement('canvas').getContext('webgl2'), names = gl?.getExtension('WEBGL_debug_renderer_info');
  return gl !== null && !/swiftshader|llvmpipe|softpipe|software|basic render/i.test(gl.getParameter(names ? names.UNMASKED_RENDERER_WEBGL : gl.RENDERER));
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
