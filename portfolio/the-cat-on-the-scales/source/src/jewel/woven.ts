import * as THREE from 'three';

/** A woven gold bracelet on a velvet roll. Every stitch is real geometry, so it catches the light. */
export function wovenBracelet(): THREE.Group {
  const g = new THREE.Group();
  const gold = new THREE.MeshPhysicalMaterial({ color: 0xffc65c, metalness: 1, roughness: 0.2, clearcoat: 0.25, clearcoatRoughness: 0.25 });
  const deep = new THREE.MeshStandardMaterial({ color: 0x9a6217, metalness: 1, roughness: 0.45 });

  const R = 1, rows = 15, around = 132, pitch = 0.0475;
  const half = (rows * pitch) / 2;
  /** The camera looks at the front of the roll from a little above. What lies behind the roll is never seen, so it is left out. */
  const seen = (t: number) => Math.cos(t - 1.32) > -0.4;

  // dark band behind the weave, so the gaps read as depth
  const back = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.012, R - 0.012, half * 2, 160, 1, true), deep);
  back.rotation.z = Math.PI / 2; g.add(back);

  // knit stitches: two slim grains leaning together in a V
  const grain = new THREE.SphereGeometry(1, 12, 8);
  const mesh = new THREE.InstancedMesh(grain, gold, rows * around * 2);
  const m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(0.0125, 0.03, 0.0135);
  let i = 0;
  for (let r = 0; r < rows; r++) for (let a = 0; a < around; a++) {
    const t = (a / around) * Math.PI * 2;
    if (seen(t)) for (const side of [-1, 1]) {
      const x = (r - (rows - 1) / 2) * pitch + side * pitch * 0.245;
      const outer = new THREE.Matrix4().makeRotationX(t);
      p.set(x, R + 0.006, 0);
      // grain lies along the band, leaning towards its partner
      q.setFromEuler(e.set(Math.PI / 2, 0, side * 0.52));
      m.compose(p, q, s);
      mesh.setMatrixAt(i++, outer.multiply(m));
    }
  }
  mesh.count = i; g.add(mesh);

  // beaded edges
  const bead = new THREE.InstancedMesh(new THREE.SphereGeometry(0.019, 14, 10), gold, 2 * 170);
  i = 0;
  for (const x of [-half - 0.012, half + 0.012]) for (let a = 0; a < 170; a++) {
    const t = (a / 170) * Math.PI * 2;
    if (seen(t)) bead.setMatrixAt(i++, new THREE.Matrix4().makeTranslation(x, Math.cos(t) * (R + 0.004), Math.sin(t) * (R + 0.004)));
  }
  bead.count = i; g.add(bead);

  // clasp: a plate with filigree scrolls and one blue glass stone, facing the camera
  const clasp = new THREE.Group();
  const satin = new THREE.MeshPhysicalMaterial({ color: 0x9a6620, metalness: 1, roughness: 0.5 });
  const plate = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.03, R + 0.03, half * 2 + 0.07, 48, 1, false, Math.PI / 2 - 0.19, 0.38), satin);
  plate.rotation.z = Math.PI / 2; clasp.add(plate);
  const wire = new THREE.MeshPhysicalMaterial({ color: 0xffdf96, metalness: 1, roughness: 0.12 });
  const onPlate = (u: number, v: number, lift: number) => { const t = v / (R + 0.03); return new THREE.Vector3(u, Math.cos(t) * (R + 0.03 + lift), Math.sin(t) * (R + 0.03 + lift)); };
  const curl = (cu: number, cv: number, r: number, turn: number, dir: number) => {
    const pts = Array.from({ length: 34 }, (_, k) => { const f = k / 33, ang = turn + dir * f * Math.PI * 3.1, rr = r * (1 - f * 0.86); return onPlate(cu + Math.cos(ang) * rr, cv + Math.sin(ang) * rr, 0.012); });
    clasp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 70, 0.0085, 8), wire));
  };
  for (const u of [-1, 1]) for (const v of [-1, 1]) { curl(u * 0.235, v * 0.105, 0.085, u > 0 ? Math.PI : 0, u * v); curl(u * 0.34, v * 0.06, 0.05, u > 0 ? Math.PI : 0, -u * v); }
  const rope = (v: number) => { const pts = Array.from({ length: 24 }, (_, k) => onPlate(-half - 0.03 + (k / 23) * (half * 2 + 0.06), v, 0.01)); clasp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 60, 0.013, 8), wire)); };
  rope(-0.19); rope(0.19);
  // small gold beads round the stone
  for (let k = 0; k < 18; k++) { const a = (k / 18) * Math.PI * 2; const b = new THREE.Mesh(new THREE.SphereGeometry(0.014, 12, 10), wire); b.position.copy(onPlate(Math.cos(a) * 0.115, Math.sin(a) * 0.115, 0.012)); clasp.add(b); }
  const stone = new THREE.Mesh(new THREE.SphereGeometry(0.088, 40, 28), new THREE.MeshPhysicalMaterial({ color: 0x1546c8, metalness: 0, roughness: 0.04, clearcoat: 1, clearcoatRoughness: 0.02, specularIntensity: 1, sheen: 0 }));
  stone.scale.set(1, 0.5, 1); stone.position.copy(onPlate(0, 0, 0.012)); clasp.add(stone);
  clasp.rotation.x = 1.02; g.add(clasp);

  // velvet roll
  const velvet = new THREE.MeshPhysicalMaterial({ color: 0x24060f, roughness: 1, metalness: 0, sheen: 0.55, sheenRoughness: 0.5, sheenColor: new THREE.Color(0x9c2a40) });
  const roll = new THREE.Mesh(new THREE.CapsuleGeometry(R - 0.03, 5, 24, 96), velvet); roll.rotation.z = Math.PI / 2; g.add(roll);
  return g;
}
