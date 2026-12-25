import { C } from './palette.ts';
import { Layer, type P2 } from './raster.ts';

export type Pose = 'yok-artik' | 'deal';

const cx = 322;
const mirror = (pts: readonly P2[]): P2[] => pts.map(([x, y]): P2 => [2 * cx - x, y]);

/** Usta, the master, waist up behind the counter. Light falls from the upper left. */
export function usta(l: Layer, pose: Pose): void {
  body(l, pose);
  head(l, pose);
  arms(l, pose);
}

function body(l: Layer, _pose: Pose): void {
  const b = new Layer(l.w, l.h);
  // shirt
  b.poly([[290, 122], [296, 109], [308, 102], [318, 98], [326, 98], [336, 102], [348, 109], [354, 122], [357, 158], [287, 158]], C.white);
  b.poly([[340, 104], [348, 109], [354, 122], [357, 158], [345, 158], [346, 124]], C.whiteS, [C.white]);
  // waistcoat
  const left: P2[] = [[303, 104], [313, 101], [321, 124], [321, 158], [294, 158], [297, 126]];
  b.poly(left, C.green); b.poly(mirror(left), C.green);
  b.poly([[344, 112], [348, 126], [351, 158], [338, 158], [337, 130]], C.greenD, [C.green]);
  b.poly([[297, 126], [301, 116], [303, 158], [294, 158]], C.greenL, [C.green]);
  // embroidered edge
  b.stroke([[313, 101], [317, 112], [321, 125], [321, 158]], 0.9, 0.9, C.goldB, [C.green, C.greenD, C.greenL]);
  b.stroke([[331, 101], [327, 112], [323, 125], [323, 158]], 0.9, 0.9, C.gold, [C.green, C.greenD, C.greenL]);
  for (const y of [130, 139, 148]) { b.ellipse(322, y, 1.6, 1.6, C.goldB); b.set(323, y + 1, C.goldD); }
  for (const [x, y] of [[306, 118], [304, 132], [303, 146], [338, 118], [340, 132], [341, 146]] as const) {
    b.poly([[x, y - 4], [x + 2, y], [x, y + 4], [x - 2, y]], x < cx ? C.gold : C.goldD); b.set(x, y, C.red);
  }
  // neck
  b.poly([[314, 84], [330, 84], [331, 100], [322, 108], [313, 100]], C.skin);
  b.poly([[318, 88], [330, 86], [331, 100], [324, 104]], C.skinS, [C.skin]);
  // red neckerchief
  b.poly([[309, 100], [315, 96], [322, 104], [329, 96], [335, 100], [326, 113], [322, 119], [318, 113]], C.red);
  b.poly([[329, 96], [335, 100], [326, 113], [322, 119], [322, 106]], C.redD, [C.red]);
  for (const [x, y] of [[313, 101], [317, 106], [320, 112], [331, 101], [326, 108]] as const) b.set(x, y, C.white);
  b.outline(C.ink).onto(l);
}

/** The head is drawn on its own sheet, then set down a little lower and, when she shouts, leaning in. */
function head(l: Layer, pose: Pose): void {
  const sheet = new Layer(l.w, l.h);
  drawHead(sheet, pose);
  sheet.onto(l, pose === 'yok-artik' ? -2 : 0, 6);
}

function drawHead(l: Layer, pose: Pose): void {
  // hair behind, with the bun
  const h = new Layer(l.w, l.h);
  h.ellipse(326, 28, 11, 8, C.hair);
  h.poly([[303, 60], [303, 47], [308, 38], [317, 33], [328, 33], [337, 38], [341, 47], [342, 60], [341, 72], [337, 80], [331, 80], [313, 80], [307, 80], [303, 72]], C.hair);
  h.poly([[336, 40], [341, 47], [342, 60], [341, 72], [337, 80], [331, 80], [335, 60]], C.hairD, [C.hair]);
  h.ellipse(330, 30, 7, 5, C.hairD, [C.hair]); h.ellipse(325, 27, 8, 5, C.hair, [C.hairD]);
  h.stroke([[316, 28], [321, 22], [330, 22]], 0.9, 0.9, C.hairL, [C.hair]);
  h.stroke([[318, 31], [324, 26], [333, 27]], 0.7, 0.7, C.hairL, [C.hair]);
  h.stroke([[304, 62], [305, 70], [309, 78]], 0.6, 0.6, C.hairL, [C.hair]);
  // a graver holds the bun
  h.stroke([[311, 34], [340, 21]], 0.9, 0.9, C.goldB); h.stroke([[337, 22], [345, 18]], 2, 1.6, C.woodL); h.set(345, 17, C.redL);
  h.outline(C.ink).onto(l);

  const f = new Layer(l.w, l.h);
  f.ellipse(306.5, 65, 2.4, 4, C.skinS); f.ellipse(337.5, 65, 2.4, 4, C.skinS);
  f.poly([[307, 52], [312, 45], [332, 45], [337, 52], [338, 63], [336, 73], [331, 81], [325, 87], [319, 87], [313, 81], [308, 73], [306, 63]], C.skin);
  f.poly([[331, 45], [337, 52], [338, 63], [336, 73], [331, 81], [325, 87], [321, 87], [330, 77], [333, 66], [333, 54]], C.skinS, [C.skin]);
  f.ellipse(313, 60, 5, 9, C.skinL, [C.skin]); f.ellipse(320, 50, 8, 3, C.skinL, [C.skin]);
  f.ellipse(306, 72, 1.8, 2.4, C.turqL); f.set(306, 69, C.goldB); f.ellipse(338, 72, 1.8, 2.4, C.turq); f.set(338, 69, C.gold);
  f.outline(C.ink).onto(l);
  face(l, pose);

  // hair in front, parted and swept back over the temples
  const skins = [C.skin, C.skinS, C.skinL];
  const g = new Layer(l.w, l.h);
  g.poly([[304, 64], [304, 49], [309, 40], [318, 35], [328, 35], [336, 40], [340, 49], [340, 64], [338, 58], [336, 52], [330, 47], [323, 45], [315, 48], [309, 53], [307, 59]], C.hairL);
  g.poly([[327, 36], [336, 40], [340, 49], [340, 64], [338, 58], [336, 52], [330, 47], [323, 45]], C.hair, [C.hairL]);
  g.stroke([[307, 56], [311, 47], [321, 41]], 0.7, 0.7, C.hair, [C.hairL]);
  g.stroke([[309, 46], [316, 40], [324, 39]], 0.6, 0.6, C.hair, [C.hairL]);
  g.stroke([[327, 42], [334, 46], [338, 54]], 0.6, 0.6, C.hairD, [C.hair]);
  g.stroke([[329, 38], [336, 43], [339, 50]], 0.6, 0.6, C.hairL, [C.hair]);
  g.onto(l);
  // a soft shadow where the hair meets the face, instead of a hard line
  for (let y = 44; y < 66; y++) for (let x = 304; x < 342; x++) {
    if (skins.includes(l.get(x, y) as never) && (g.get(x, y - 1) !== -1 || g.get(x - 1, y) !== -1 || g.get(x + 1, y) !== -1)) l.set(x, y, C.skinLine);
  }

  // loupe on a band, pushed up on the forehead
  const b = new Layer(l.w, l.h);
  b.stroke([[304, 47], [311, 42], [321, 40], [331, 41], [340, 46]], 1.5, 1.5, C.wood);
  b.stroke([[305, 46], [312, 41], [321, 39]], 0.5, 0.5, C.woodL, [C.wood]);
  b.ellipse(330, 38, 6.4, 6.4, C.gold); b.ellipse(329.4, 37.4, 5.6, 5.6, C.goldB, [C.gold]);
  b.ellipse(330, 38, 4.4, 4.4, C.turqL); b.poly([[327, 41], [333, 35], [335, 37], [330, 43]], C.white, [C.turqL]);
  b.outline(C.ink).onto(l);
}

function face(l: Layer, pose: Pose): void {
  const s = [C.skin, C.skinS, C.skinL];
  const brow = C.hairD;
  if (pose === 'yok-artik') {
    // brows shoot up: she cannot believe it
    l.stroke([[309, 56], [312, 52], [316, 52], [320, 55]], 1.2, 1, brow, s);
    l.stroke([[325, 53], [329, 49], [333, 50], [336, 54]], 1.2, 1, brow, s);
    // round eyes, white all round the iris
    for (const [x, y] of [[315, 62], [330, 62]] as const) {
      l.ellipse(x, y, 4.4, 3.9, C.ink); l.ellipse(x, y, 3.6, 3.1, C.white);
      l.ellipse(x + 0.2, y + 0.2, 1.7, 1.7, C.turqD); l.set(x, y, C.ink); l.set(x + 1, y, C.ink); l.set(x, y + 1, C.ink); l.set(x - 1, y - 1, C.white);
      l.set(x - 5, y - 2, C.ink); l.set(x + 5, y - 2, C.ink);
    }
    l.stroke([[312, 68], [315, 69], [318, 68]], 0.5, 0.5, C.skinS, s); l.stroke([[328, 68], [331, 69], [333, 68]], 0.5, 0.5, C.skinS, s);
    // mouth wide open
    l.poly([[317, 74], [327, 74], [330, 77], [329, 82], [325, 85], [319, 85], [315, 82], [314, 77]], C.ink);
    l.poly([[318, 75], [326, 75], [329, 78], [328, 81], [324, 84], [320, 84], [316, 81], [315, 78]], C.redD);
    l.rect(317, 75, 11, 2, C.white); l.ellipse(322, 83, 3.6, 2, C.redL, [C.redD]);
    l.stroke([[310, 72], [312, 77]], 0.5, 0.5, C.skinS, s); l.stroke([[334, 72], [332, 77]], 0.5, 0.5, C.skinLine, s);
    // colour in her cheeks
    l.ellipse(311, 71, 2, 1.4, C.redL, s); l.ellipse(333, 71, 1.8, 1.2, C.redL, s);
  } else {
    l.stroke([[309, 56], [313, 54], [319, 56]], 1, 0.8, brow, s); l.stroke([[325, 56], [331, 54], [335, 56]], 1, 0.8, brow, s);
    for (const x of [311, 326]) {
      l.stroke([[x, 63], [x + 2, 61], [x + 5, 61], [x + 7, 63]], 0.8, 0.8, C.ink); l.set(x - 1, 62, C.ink, s);
      l.stroke([[x + 1, 66], [x + 4, 67], [x + 6, 66]], 0.5, 0.5, C.skinS, s);
    }
    l.set(308, 64, C.skinS, s); l.set(308, 66, C.skinS, s); l.set(336, 64, C.skinLine, s); l.set(336, 66, C.skinLine, s);
    l.poly([[313, 74], [322, 77], [331, 74], [328, 81], [322, 83], [316, 81]], C.ink); l.poly([[315, 75], [322, 77], [329, 75], [327, 79], [322, 81], [317, 79]], C.white);
    l.stroke([[312, 73], [322, 76], [332, 73]], 0.5, 0.5, C.redD); l.ellipse(311, 71, 2.4, 1.6, C.redL, s); l.ellipse(332, 71, 2, 1.4, C.redL, s);
    l.stroke([[309, 73], [311, 77]], 0.5, 0.5, C.skinS, s); l.stroke([[335, 73], [333, 77]], 0.5, 0.5, C.skinLine, s);
  }
  // nose
  l.stroke([[323, 61], [324, 66], [325, 69]], 0.6, 0.6, C.skinS, s); l.rect(319, 71, 6, 1, C.skinS, s); l.set(319, 70, C.skinLine, s); l.set(325, 70, C.skinLine, s); l.set(321, 69, C.skinL, s);
}

function arms(l: Layer, pose: Pose): void {
  if (pose === 'yok-artik') {
    // her left: raised, palm up
    const a = new Layer(l.w, l.h);
    a.poly([[299, 108], [290, 113], [281, 128], [277, 137], [284, 145], [292, 141], [301, 126]], C.white);
    a.poly([[284, 145], [292, 141], [301, 126], [299, 120], [288, 138]], C.whiteS, [C.white]);
    a.outline(C.ink).onto(l);
    const h = new Layer(l.w, l.h);
    h.poly([[275, 140], [268, 128], [265, 112], [273, 108], [277, 118], [285, 131], [286, 141], [281, 145]], C.skin);
    h.poly([[281, 145], [286, 141], [285, 131], [277, 118], [276, 124], [280, 136]], C.skinS, [C.skin]);
    // palm and fingers
    h.poly([[261, 112], [257, 105], [259, 97], [268, 94], [277, 97], [278, 107], [273, 113]], C.skinL);
    h.stroke([[260, 101], [255, 95], [252, 90]], 2.5, 1.9, C.skinL); h.stroke([[263, 97], [260, 90], [259, 84]], 2.5, 1.9, C.skinL);
    h.stroke([[269, 96], [268, 88], [268, 82]], 2.5, 1.9, C.skinL); h.stroke([[275, 98], [276, 91], [277, 86]], 2.4, 1.8, C.skinL);
    h.stroke([[276, 106], [282, 102], [286, 98]], 2.5, 1.9, C.skin);
    h.outline(C.ink);
    h.line(261, 98, 256, 91, C.skinLine, [C.skinL]); h.line(265, 95, 264, 87, C.skinLine, [C.skinL]); h.line(272, 95, 273, 88, C.skinLine, [C.skinL]);
    h.stroke([[262, 105], [267, 107], [274, 104]], 0.5, 0.5, C.skinS, [C.skinL]); h.stroke([[263, 101], [268, 102], [274, 100]], 0.5, 0.5, C.skinS, [C.skinL]);
    h.set(252, 89, C.white, [C.skinL]); h.set(259, 83, C.white, [C.skinL]); h.set(268, 81, C.white, [C.skinL]);
    h.onto(l);
    // her right: flat on the counter
    const r = new Layer(l.w, l.h);
    r.poly([[345, 107], [354, 112], [362, 128], [366, 142], [357, 146], [348, 134], [345, 122]], C.whiteS);
    r.poly([[345, 107], [351, 110], [357, 126], [360, 144], [357, 146], [348, 134], [345, 122]], C.white, [C.whiteS]);
    r.outline(C.ink).onto(l);
    const q = new Layer(l.w, l.h);
    q.poly([[357, 143], [366, 140], [370, 148], [374, 153], [360, 156], [357, 150]], C.skin); q.poly([[364, 141], [366, 140], [370, 148], [374, 153], [368, 154]], C.skinS, [C.skin]);
    q.poly([[358, 150], [372, 150], [380, 154], [380, 157], [358, 157]], C.skin); q.outline(C.ink);
    for (const x of [366, 371, 376]) q.line(x, 154, x + 1, 156, C.skinS, [C.skin]);
    q.onto(l);
    const k = new Layer(l.w, l.h); k.stroke([[354, 145], [368, 141]], 2.6, 2.6, C.white); k.stroke([[356, 147], [369, 143]], 0.8, 0.8, C.whiteS, [C.white]); k.outline(C.ink).onto(l);
  } else {
    // hand on heart
    const a = new Layer(l.w, l.h);
    a.poly([[299, 108], [290, 113], [283, 130], [284, 142], [292, 146], [303, 138], [302, 126]], C.white);
    a.poly([[284, 142], [292, 146], [303, 138], [302, 130], [292, 138]], C.whiteS, [C.white]); a.outline(C.ink).onto(l);
    const h = new Layer(l.w, l.h);
    h.poly([[291, 144], [288, 137], [300, 128], [311, 121], [316, 128], [304, 139]], C.skin); h.poly([[291, 144], [304, 139], [316, 128], [313, 126], [300, 136]], C.skinS, [C.skin]);
    h.poly([[309, 120], [320, 115], [327, 116], [329, 120], [326, 126], [316, 130], [311, 128]], C.skinL); h.outline(C.ink);
    for (const y of [118, 121, 124]) h.line(320, y, 327, y + 1, C.skinS, [C.skinL]);
    h.onto(l);
    const c = new Layer(l.w, l.h); c.stroke([[287, 134], [294, 145]], 2.8, 2.8, C.white); c.stroke([[290, 136], [296, 145]], 0.8, 0.8, C.whiteS, [C.white]); c.outline(C.ink).onto(l);
    // raising a glass of tea
    const r = new Layer(l.w, l.h);
    r.poly([[345, 107], [354, 112], [362, 126], [366, 136], [360, 144], [350, 138], [344, 124]], C.whiteS); r.poly([[345, 107], [351, 110], [357, 124], [358, 142], [350, 138], [344, 124]], C.white, [C.whiteS]); r.outline(C.ink).onto(l);
    const q = new Layer(l.w, l.h);
    q.poly([[359, 142], [366, 134], [371, 120], [378, 122], [375, 136], [367, 146]], C.skin); q.poly([[367, 146], [375, 136], [378, 122], [375, 121], [371, 134]], C.skinS, [C.skin]); q.outline(C.ink).onto(l);
    const k = new Layer(l.w, l.h); k.stroke([[358, 137], [368, 146]], 2.8, 2.8, C.white); k.stroke([[358, 140], [366, 147]], 0.8, 0.8, C.whiteS, [C.white]); k.outline(C.ink).onto(l);
    tea(l, 375, 117, 1);
    const g = new Layer(l.w, l.h); g.poly([[369, 114], [380, 112], [382, 118], [379, 122], [370, 122]], C.skinL); g.outline(C.ink); g.line(371, 116, 380, 115, C.skinS, [C.skinL]); g.line(371, 119, 380, 118, C.skinS, [C.skinL]); g.onto(l);
  }
}

/** A tulip-shaped tea glass: wide rim, narrow waist, round belly. `full` runs from 0 to 1. The foot sits at (x, y). */
const TULIP = [5, 5, 4, 4, 3, 3, 3, 4, 4, 5, 5, 5, 4, 3, 3, 4];
export function tea(l: Layer, x: number, y: number, full: number): void {
  const g = new Layer(l.w, l.h), n = TULIP.length;
  const line = 2 + Math.round((1 - full) * 10);
  TULIP.forEach((half, j) => {
    const yy = y - n + j, wet = j >= line && j < 13;
    g.rect(x - half, yy, half * 2 + 1, 1, wet ? (j === line ? C.redL : C.red) : C.whiteS);
    g.rect(x - half, yy, 2, 1, wet ? C.redL : C.white);
    if (wet && half > 3) g.set(x + half, yy, C.redD);
  });
  g.rect(x - 5, y - n, 11, 1, C.goldB);
  g.outline(C.ink).onto(l);
}
export function saucer(l: Layer, x: number, y: number): void {
  const s = new Layer(l.w, l.h); s.ellipse(x, y, 10, 2.4, C.white); s.ellipse(x, y, 6, 1.4, C.whiteS); s.set(x - 8, y, C.red); s.set(x + 8, y, C.red); s.set(x - 5, y + 1, C.cobalt); s.set(x + 5, y + 1, C.cobalt); s.outline(C.ink).onto(l);
}
