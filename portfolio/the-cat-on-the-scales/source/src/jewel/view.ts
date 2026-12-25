import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** A moment in which the page can paint and answer. */
const breath = () => new Promise<void>((done) => { setTimeout(done, 20); });

/** Shows one piece at the screen's full resolution, next to the pixel world. Getting ready takes about a second. So it is done
 *  in steps, and where the browser can, it compiles the shaders beside the page. */
export async function jewelView(canvas: HTMLCanvasElement, piece: THREE.Object3D) {
  await breath();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
  await breath();
  const scene = new THREE.Scene();
  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.03).texture;
  scene.environmentIntensity = 0.5;
  const key = new THREE.DirectionalLight(0xfff0cf, 3.2); key.position.set(-2.4, 3.4, 3.2); scene.add(key);
  const rim = new THREE.DirectionalLight(0x7fb7ff, 1.6); rim.position.set(3, 1.5, -1.5); scene.add(rim);
  const warm = new THREE.PointLight(0xff9a4a, 6, 8); warm.position.set(1.6, -0.6, 2.6); scene.add(warm);
  const camera = new THREE.PerspectiveCamera(30, 1, 0.1, 30);
  camera.position.set(0, 1.15, 4.45); camera.lookAt(0, 0.0, 0);
  scene.add(piece);
  await breath();
  if (renderer.extensions.has('KHR_parallel_shader_compile')) await renderer.compileAsync(scene, camera);
  /** Draws the piece turned by this angle. Its front, one unit before its axis, stays in the middle of the picture. */
  const draw = (turn: number) => {
    // The place changes with the window, its zoom, and a phone that is turned. The stitches are so fine that they need at
    // least two pixels for each CSS pixel.
    const { width, height } = canvas.getBoundingClientRect(), sharp = Math.max(2, devicePixelRatio);
    const w = Math.round(width * sharp), h = Math.round(height * sharp);
    if (canvas.width !== w || canvas.height !== h) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    piece.rotation.y = turn; piece.position.x = -Math.sin(turn); renderer.render(scene, camera);
  };
  return { draw, dispose: () => { pmrem.dispose(); renderer.dispose(); } };
}
