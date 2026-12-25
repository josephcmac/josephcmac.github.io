import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

/** Shows one piece at the screen's full resolution, next to the pixel world. */
export function jewelView(canvas: HTMLCanvasElement, piece: THREE.Object3D) {
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.05;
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
  /** The canvas changes its size with the window, and with a phone that is turned. */
  const size = new THREE.Vector2();
  const draw = (turn = 0, shift = 0) => {
    const { clientWidth: w, clientHeight: h } = canvas;
    if (!renderer.getSize(size).equals(new THREE.Vector2(w, h))) { renderer.setSize(w, h, false); camera.aspect = w / h; camera.updateProjectionMatrix(); }
    piece.rotation.y = turn; piece.position.x = shift; renderer.render(scene, camera);
  };
  return { draw, dispose: () => { pmrem.dispose(); renderer.dispose(); } };
}
