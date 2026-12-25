import { C } from './palette.ts';
import { mirror, POSES, type Pose, type Stance } from './poses.ts';
import { Layer, type P2 } from './raster.ts';

const cx = 322;

/** Usta, the master, waist up behind the counter. Light falls from the upper left. */
export function usta(l: Layer, pose: Pose): void {
  const stance = POSES[pose];
  body(l);
  head(l, stance);
  stance.arms(l);
}

function body(l: Layer): void {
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

/** The head is drawn on its own sheet, then set down where the stance wants it. */
function head(l: Layer, stance: Stance): void {
  const sheet = new Layer(l.w, l.h);
  drawHead(sheet, stance);
  sheet.onto(l, ...stance.head);
}

function drawHead(l: Layer, { face, nose: [i, j] = [0, 0] }: Stance): void {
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
  face(l);
  const s = [C.skin, C.skinS, C.skinL];
  l.stroke([[323 + i, 61 + j], [324 + i, 66 + j], [325 + i, 69 + j]], 0.6, 0.6, C.skinS, s); l.rect(319 + i, 71 + j, 6, 1, C.skinS, s); l.set(319 + i, 70 + j, C.skinLine, s); l.set(325 + i, 70 + j, C.skinLine, s); l.set(321 + i, 69 + j, C.skinL, s);

  // hair in front, parted and swept back over the temples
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
    if (s.includes(l.get(x, y) as never) && (g.get(x, y - 1) !== -1 || g.get(x - 1, y) !== -1 || g.get(x + 1, y) !== -1)) l.set(x, y, C.skinLine);
  }

  // loupe on a band, pushed up on the forehead
  const b = new Layer(l.w, l.h);
  b.stroke([[304, 47], [311, 42], [321, 40], [331, 41], [340, 46]], 1.5, 1.5, C.wood);
  b.stroke([[305, 46], [312, 41], [321, 39]], 0.5, 0.5, C.woodL, [C.wood]);
  b.ellipse(330, 38, 6.4, 6.4, C.gold); b.ellipse(329.4, 37.4, 5.6, 5.6, C.goldB, [C.gold]);
  b.ellipse(330, 38, 4.4, 4.4, C.turqL); b.poly([[327, 41], [333, 35], [335, 37], [330, 43]], C.white, [C.turqL]);
  b.outline(C.ink).onto(l);
}
