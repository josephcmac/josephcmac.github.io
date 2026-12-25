import type { Mood } from '../engine/types.ts';
import { C } from './palette.ts';
import { jewelBox, lokum, part, pixels, ring, tea } from './props.ts';
import type { Layer, P2 } from './raster.ts';

/** Her stance for each mood that her face shows, for an insult, and for the end of a haggle. */
export type Pose = Mood | 'yok-artik' | 'deal' | 'no-deal';

export interface Stance {
  /** How far the head moves. */
  readonly head: readonly [dx: number, dy: number];
  /** How far the nose moves on the face, for a chin that is up or a head that is turned. */
  readonly nose?: readonly [dx: number, dy: number];
  /** Brows, eyes and mouth, painted before the hair falls over the forehead. */
  face(l: Layer): void;
  /** Both arms, and what the hands hold. Left and right are those of the picture. */
  arms(l: Layer): void;
}

const cx = 322;
export const mirror = (pts: readonly P2[]): P2[] => pts.map(([x, y]): P2 => [2 * cx - x, y]);
const s = [C.skin, C.skinS, C.skinL];
const brow = C.hairD;

/** A shape with the light on its upper left: the light side is the same shape, moved by dx and dy. */
function lit(l: Layer, pts: readonly P2[], light: number, shade: number, dx: number, dy: number): void {
  l.poly(pts, shade); l.poly(pts.map(([x, y]): P2 => [x + dx, y + dy]), light, [shade]);
}
const sleeve = (l: Layer, pts: readonly P2[]): void => part(l, (p) => lit(p, pts, C.white, C.whiteS, -4, -3));
/** A forearm with its hand, on one sheet so that no line parts them at the wrist. */
const arm = (l: Layer, pts: readonly P2[], x = 0, y = 0, hand = ''): void => part(l, (p) => { lit(p, pts, C.skin, C.skinS, -2, -4); pixels(p, x, y, hand); });
/** The rolled end of a sleeve, from one edge of the arm to the other. The shade lies under a flat one, and on the right of a steep one. */
const cuff = (l: Layer, a: P2, b: P2): void => part(l, (p) => {
  const [dx, dy] = Math.abs(b[0] - a[0]) > Math.abs(b[1] - a[1]) ? [0, -1.5] : [-1.5, 0];
  p.stroke([a, b], 2.8, 2.8, C.whiteS); p.stroke([[a[0] + dx, a[1] + dy], [b[0] + dx, b[1] + dy]], 2.8, 2.8, C.white, [C.whiteS]);
});

/** The years in her face, the same in every mood: a fold on each side of the mouth, which moves up and down with it. */
function folds(l: Layer, y: number, dx = 0): void {
  l.stroke([[310 + dx, y], [312 + dx, y + 5]], 0.5, 0.5, C.skinS, s); l.stroke([[334 + dx, y], [332 + dx, y + 5]], 0.5, 0.5, C.skinLine, s);
}

/** The arm that has nothing to do lies before her on the counter. */
function restingArm(l: Layer): void {
  sleeve(l, [[299, 108], [291, 112], [285, 122], [282, 134], [283, 147], [289, 153], [297, 151], [307, 145], [303, 122]]);
  arm(l, [[296, 143], [310, 146], [310, 157], [295, 157]], 304, 146, `
    .....LLLLLLLL..........
    ..LLLLLLLLLLLLLLL......
    LLLLLLLLLLLLLLLLLLLL...
    LLLLLLLLLLLLLsssssss...
    LLLLLLLLLLLLLLLLLLLLLL.
    LLLLLLLLLLLLLLLLLLLLLL.
    mLLLLLLLLLLLLssssssss..
    mLLLLLLLLLLLLLLLLLLLLL.
    mmLLLLLLLLLLLLLLLLLLL..
    mmmLLLLLLLLLLsssssss...
    mmmmLLLLLLLLLLLLLLLL...
    ssmmmmmmLLLLLLLLLL.....`);
  cuff(l, [297, 142], [294, 154]);
}

export const POSES: Readonly<Record<Pose, Stance>> = {
  warm: {
    head: [-1, 6],
    face(l) {
      // friendly eyes that look at you, and a smile that lifts the lower lids and shows a little of her teeth
      folds(l, 72); l.ellipse(311, 71, 2.4, 1.6, C.redL, s); l.ellipse(332, 71, 2, 1.4, C.redL, s);
      pixels(l, 307, 53, `
        ....bbbbb..............bbbbb...
        ..bbbbbbbbbb........bbbbbbbbbb.
        ..bb......bb........bb......bb.`);
      pixels(l, 307, 60, `
        ......KKKKK..........KKKKK.....
        ....KKWTTTWKK......KKWTTTWKK...
        ...K..WTKTW..K....K..WTKTW..K..
        .....sssssss........sssssss....
        ..s..........................a.
        ...............................
        ..s..s....s..........s....s..a.
        ......ssss............ssss.....`);
      pixels(l, 313, 73, `
        D.................D
        .DD.............DD.
        ..KWDDDDDDDDDDDWK..
        ...KWWWWWWWWWWWK...
        ....KKWWWWWWWKK....
        ......KKKKKKK......
        .......rrrrr.......`);
    },
    arms(l) {
      restingArm(l);
      // on the right: the elbow at her side, and a dish of lokum on her fingertips
      sleeve(l, [[345, 107], [354, 112], [361, 123], [366, 136], [363, 145], [351, 143], [343, 133], [342, 121]]);
      arm(l, [[354, 137], [365, 141], [371, 130], [372, 118], [362, 117], [359, 126]], 354, 104, `
        ........LL..LL...LL....
        ........LL..LL...LL....
        LL......LLs.LLs..LLs.LL
        LLL.....LLs.LLs..LLs.LL
        LLLL....LLLsLLL..LLs.LL
        .LLLL..sLLLsLLLs.LLsLLL
        ..LLLLLsLLLsLLLs.LLsLLL
        ..mLLLLLLLLsLLLsLLLLLL.
        ...mLLLLLLLLLLLLLLLLLL.
        ...mmLLLLLLLLLLLLLLLL..
        ....mmLLLLLLLLLLLLLLm..
        .....mmLLLLLLLLLLLLm...
        ......mmLLLLLLLLLmm....
        .......mmLLLLLLLmm.....
        .......mmmLLLLmmm......
        ........mmmmmmmm.......`);
      cuff(l, [354, 134], [367, 141]);
      lokum(l, 367, 101);
    },
  },
  businesslike: {
    head: [2, 6],
    face(l) {
      // level brows, eyes on the scales, a straight mouth
      folds(l, 73);
      pixels(l, 307, 55, `
        ....bbbbbbb.........bbbbbbb....
        ..bbbbbbbbbb.......bbbbbbbbbb..`);
      pixels(l, 307, 60, `
        .....KKKKKKK........KKKKKKK....
        ....KWWWTTTKK......KWWWTTTKK...
        .....WWWTKT.........WWWTKT.....
        .....sWWTTT.........sWWTTT.....
        ......sssss..........sssss.....
        ...............................
        .....ss....s........ss....s....
        .......ssss...........ssss.....`);
      pixels(l, 317, 77, `
        DDDDDDDDDDD
        ..rrrrrr...
        ...........
        ...sssss...`);
    },
    arms(l) {
      restingArm(l);
      // on the right: a brass weight for the pan. The hand comes from above, since a ring of thumb and finger is an insult in Turkey
      part(l, (p) => pixels(p, 381, 111, '..GGg.. ..GGg.. ...g... GGGGGgg fGGGGgg fGGGGgg GGGGggg'));
      arm(l, [[363, 126], [372, 100], [382, 102], [380, 111], [373, 133]], 374, 95, `
        .......LLLLLLL.........
        .....LLLLLLLLLLLL......
        ...LLLLLLLLLLLLLLLL....
        ..LLLLLLLLLLLLLLLLLL...
        .LLLLLLLLLLLLLLsLLLLL..
        LLLLLLLLLLLLLLLsLLLsLL.
        LLLLLLLLLLLLLLLLsLLsLLm
        mLLLLLLLLLLLLLLLsLLsLLm
        mmLLLLLLLLsLLLLLsLLsLLm
        .mmmLLLLLLsLLLLLsLLsLm.
        ...mmLLLLLsLLLLLsLLsm..
        ....mLLLLLsLLLLs.sss...
        .....mLLLLsLLLLs.......
        .....mLLLLsLLLm........
        .....LLLLLsLLLL........
        .....LLLLLsLLLL........
        .....LLLL...LLL........
        ......LL....LL.........`);
      sleeve(l, [[345, 107], [354, 111], [364, 119], [371, 128], [366, 137], [354, 134], [345, 124]]);
      cuff(l, [364, 125], [372, 132]);
    },
  },
  stubborn: {
    head: [1, 2], nose: [0, -3],
    face(l) {
      // chin up: every feature sits higher, the lids are down, and the brows are far above them
      l.poly([[311, 78], [322, 82], [333, 78], [325, 87], [319, 87]], C.skinS, s); folds(l, 69);
      pixels(l, 307, 51, `
        .....bbbbb..........bbbbb......
        ...bbbbbbbbb.......bbbbbbbbb...
        ..bbb.....bbb.....bbb.....bbb..
        ..b.........................b..`);
      pixels(l, 307, 57, `
        .....sssssss........sssssss....
        ....s.......s......s.......s...
        ...KKKKKKKKKK......KKKKKKKKKK..
        ....KWTTKTWW........WWTKTTWK...
        .....sTTTTs..........sTTTTs....
        ......sssss..........sssss.....
        ...............................
        .......ssss..........ssss......`);
      pixels(l, 318, 73, `
        .DDDDDDDDD.
        D.........D
        ...........
        ..ssssss...`);
    },
    arms(l) {
      // the arm behind, its hand out of sight
      sleeve(l, [[345, 107], [354, 112], [362, 125], [364, 137], [357, 146], [347, 141], [343, 124]]);
      arm(l, [[354, 131], [353, 145], [338, 142], [320, 135], [302, 131], [302, 121], [320, 123], [340, 130]]);
      cuff(l, [357, 132], [354, 146]);
      // the arm in front, with its hand on the other sleeve
      sleeve(l, [[299, 108], [290, 113], [282, 126], [280, 138], [287, 147], [297, 142], [304, 127]]);
      arm(l, [[291, 133], [294, 146], [313, 142], [336, 133], [333, 121], [312, 128]], 330, 115, `
        .......LLL............
        ......LLLLL...........
        ......LLLLLs..........
        .....LLLLLLsLLLLL.....
        ....LLLLLLLLLLLLLLL...
        ...LLLLLLLLLLLLLLLLLL.
        ..LLLLLLLLLLssssLLLLL.
        .LLLLLLLLLLLLLLLsssss.
        LLLLLLLLLLLLLLLLLLLLLL
        mLLLLLLLLLLssssLLLLLLL
        mmLLLLLLLLLLLLLssssss.
        mmmLLLLLLLLLLLLLLLLLL.
        mmmmLLLLLLLssssLLLLLL.
        .mmmmmLLLLLLLLLssss...
        ...sssmmmmmmLLLLLL....
        ......sssssssss.......`);
      cuff(l, [288, 132], [292, 147]);
    },
  },
  offended: {
    head: [0, 11], nose: [-2, 3],
    face(l) {
      // her head is turned away, with the lids down over the ring and a small tight mouth
      folds(l, 76, -2);
      pixels(l, 306, 59, `
        ..bbbbb................bbbbb...
        ..bbbbbbb...........bbbbbbbbb..
        ......bbbbb.......bbbbbb.......
        .........bb..s..s.bbb..........`);
      pixels(l, 306, 63, `
        ....sssss...........sssss......
        ...sssssss.........sssssss.....
        ..sssssssss.......sssssssss....
        .KKKKKKKKKK......KKKKKKKKKKK...
        ....WTTKT..........TKTTW.......
        ....sssss...........sssss......
        ...............................
        ....sssss...........sssss......`);
      pixels(l, 316, 80, `
        ..DDDD..
        .D....D.
        ........
        ..ssss..`);
    },
    arms(l) {
      // on the left: the ring, between thumb and finger
      sleeve(l, [[299, 108], [291, 112], [283, 126], [279, 140], [285, 150], [296, 147], [303, 136], [303, 122]]);
      ring(l, 313, 116);
      arm(l, [[285, 142], [293, 134], [302, 128], [308, 138], [300, 144], [291, 151]], 299, 124, `
        ...........LLLL...
        ........LLLLLLLL..
        .....LLLLLLLLLLLL.
        ...LLLLLLLLLLLLLL.
        ..LLLLLLLLLsssss..
        .LLLLLLLLLLLLLLLL.
        LLLLLLLLLLLLLLLLLL
        LLLLLLLLLLLLsssss.
        mLLLLLLLLLLLLLLLLL
        mLLLLLLLLLLLLLLLL.
        mmLLLLLLLLLLssss..
        mmLLLLLLLLLLLLLLL.
        .mmLLLLLLLLLLLLL..
        .mmmmLLLLLLLLLL...
        ...ssmmmmmmm......`);
      cuff(l, [283, 140], [292, 151]);
      // on the right: a cloth that rubs it, the elbow out
      sleeve(l, [[345, 107], [355, 110], [364, 119], [369, 132], [366, 144], [356, 146], [346, 134], [342, 121]]);
      part(l, (p) => {
        p.poly([[320, 122], [320, 118], [326, 118], [334, 128], [338, 140], [341, 153], [335, 150], [330, 156], [326, 148], [321, 150], [324, 136]], C.turqL);
        p.poly([[334, 128], [338, 140], [341, 153], [335, 150], [331, 140]], C.turq, [C.turqL]); p.line(327, 136, 326, 147, C.turq, [C.turqL]);
      });
      arm(l, [[361, 134], [355, 147], [337, 135], [339, 122]], 325, 119, `
        .....LLLLLLL......
        ..LLLLLLLLLLLLL...
        .LLLLLLLLLLLLLLLm.
        .LLLLLLLLLLLLLLLmm
        ..ssssLLLLLLLLLLmm
        .LLLLLLLLLLLLLLLmm
        LLLLLLsLLLLLLLLLmm
        .sssssLLLLLLLLLLmm
        .LLLLLLLLLLLLLLmmm
        .LLLLLsLLLLLLLLmmm
        ..ssssLLLLLLLLmmm.
        ..LLLLLLLLLLLmmmm.
        ...LLLLLLLLmmmmm..
        .....mmmmmmmm.....`);
      cuff(l, [362, 133], [356, 147]);
    },
  },
  'yok-artik': {
    head: [-2, 6],
    face(l) {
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
    },
    arms(l) {
      // on the left: raised, palm up
      part(l, (p) => {
        p.poly([[299, 108], [290, 113], [281, 128], [277, 137], [284, 145], [292, 141], [301, 126]], C.white);
        p.poly([[284, 145], [292, 141], [301, 126], [299, 120], [288, 138]], C.whiteS, [C.white]);
      });
      part(l, (p) => {
        p.poly([[275, 140], [268, 128], [265, 112], [273, 108], [277, 118], [285, 131], [286, 141], [281, 145]], C.skin);
        p.poly([[281, 145], [286, 141], [285, 131], [277, 118], [276, 124], [280, 136]], C.skinS, [C.skin]);
        // palm and fingers
        p.poly([[261, 112], [257, 105], [259, 97], [268, 94], [277, 97], [278, 107], [273, 113]], C.skinL);
        p.stroke([[260, 101], [255, 95], [252, 90]], 2.5, 1.9, C.skinL); p.stroke([[263, 97], [260, 90], [259, 84]], 2.5, 1.9, C.skinL);
        p.stroke([[269, 96], [268, 88], [268, 82]], 2.5, 1.9, C.skinL); p.stroke([[275, 98], [276, 91], [277, 86]], 2.4, 1.8, C.skinL);
        p.stroke([[276, 106], [282, 102], [286, 98]], 2.5, 1.9, C.skin);
        p.line(261, 98, 256, 91, C.skinLine, [C.skinL]); p.line(265, 95, 264, 87, C.skinLine, [C.skinL]); p.line(272, 95, 273, 88, C.skinLine, [C.skinL]);
        p.stroke([[262, 105], [267, 107], [274, 104]], 0.5, 0.5, C.skinS, [C.skinL]); p.stroke([[263, 101], [268, 102], [274, 100]], 0.5, 0.5, C.skinS, [C.skinL]);
        p.set(252, 89, C.white, [C.skinL]); p.set(259, 83, C.white, [C.skinL]); p.set(268, 81, C.white, [C.skinL]);
      });
      // on the right: flat on the counter
      part(l, (p) => {
        p.poly([[345, 107], [354, 112], [362, 128], [366, 142], [357, 146], [348, 134], [345, 122]], C.whiteS);
        p.poly([[345, 107], [351, 110], [357, 126], [360, 144], [357, 146], [348, 134], [345, 122]], C.white, [C.whiteS]);
      });
      part(l, (p) => {
        p.poly([[357, 143], [366, 140], [370, 148], [374, 153], [360, 156], [357, 150]], C.skin); p.poly([[364, 141], [366, 140], [370, 148], [374, 153], [368, 154]], C.skinS, [C.skin]);
        p.poly([[358, 150], [372, 150], [380, 154], [380, 157], [358, 157]], C.skin);
        for (const x of [366, 371, 376]) p.line(x, 154, x + 1, 156, C.skinS, [C.skin]);
      });
      part(l, (p) => { p.stroke([[354, 145], [368, 141]], 2.6, 2.6, C.white); p.stroke([[356, 147], [369, 143]], 0.8, 0.8, C.whiteS, [C.white]); });
    },
  },
  deal: {
    head: [0, 6],
    face(l) {
      l.stroke([[309, 56], [313, 54], [319, 56]], 1, 0.8, brow, s); l.stroke([[325, 56], [331, 54], [335, 56]], 1, 0.8, brow, s);
      for (const x of [311, 326]) {
        l.stroke([[x, 63], [x + 2, 61], [x + 5, 61], [x + 7, 63]], 0.8, 0.8, C.ink); l.set(x - 1, 62, C.ink, s);
        l.stroke([[x + 1, 66], [x + 4, 67], [x + 6, 66]], 0.5, 0.5, C.skinS, s);
      }
      l.set(308, 64, C.skinS, s); l.set(308, 66, C.skinS, s); l.set(336, 64, C.skinLine, s); l.set(336, 66, C.skinLine, s);
      l.poly([[313, 74], [322, 77], [331, 74], [328, 81], [322, 83], [316, 81]], C.ink); l.poly([[315, 75], [322, 77], [329, 75], [327, 79], [322, 81], [317, 79]], C.white);
      l.stroke([[312, 73], [322, 76], [332, 73]], 0.5, 0.5, C.redD); l.ellipse(311, 71, 2.4, 1.6, C.redL, s); l.ellipse(332, 71, 2, 1.4, C.redL, s);
      l.stroke([[309, 73], [311, 77]], 0.5, 0.5, C.skinS, s); l.stroke([[335, 73], [333, 77]], 0.5, 0.5, C.skinLine, s);
    },
    arms(l) {
      // on the left: hand on heart
      part(l, (p) => {
        p.poly([[299, 108], [290, 113], [283, 130], [284, 142], [292, 146], [303, 138], [302, 126]], C.white);
        p.poly([[284, 142], [292, 146], [303, 138], [302, 130], [292, 138]], C.whiteS, [C.white]);
      });
      part(l, (p) => {
        p.poly([[291, 144], [288, 137], [300, 128], [311, 121], [316, 128], [304, 139]], C.skin); p.poly([[291, 144], [304, 139], [316, 128], [313, 126], [300, 136]], C.skinS, [C.skin]);
        p.poly([[309, 120], [320, 115], [327, 116], [329, 120], [326, 126], [316, 130], [311, 128]], C.skinL);
        for (const y of [118, 121, 124]) p.line(320, y, 327, y + 1, C.skinS, [C.skinL]);
      });
      part(l, (p) => { p.stroke([[287, 134], [294, 145]], 2.8, 2.8, C.white); p.stroke([[290, 136], [296, 145]], 0.8, 0.8, C.whiteS, [C.white]); });
      // on the right: a glass of tea, raised
      part(l, (p) => { p.poly([[345, 107], [354, 112], [362, 126], [366, 136], [360, 144], [350, 138], [344, 124]], C.whiteS); p.poly([[345, 107], [351, 110], [357, 124], [358, 142], [350, 138], [344, 124]], C.white, [C.whiteS]); });
      part(l, (p) => { p.poly([[359, 142], [366, 134], [371, 120], [378, 122], [375, 136], [367, 146]], C.skin); p.poly([[367, 146], [375, 136], [378, 122], [375, 121], [371, 134]], C.skinS, [C.skin]); });
      part(l, (p) => { p.stroke([[358, 137], [368, 146]], 2.8, 2.8, C.white); p.stroke([[358, 140], [366, 147]], 0.8, 0.8, C.whiteS, [C.white]); });
      tea(l, 375, 117, 1);
      part(l, (p) => { p.poly([[369, 114], [380, 112], [382, 118], [379, 122], [370, 122]], C.skinL); p.line(371, 116, 380, 115, C.skinS, [C.skinL]); p.line(371, 119, 380, 118, C.skinS, [C.skinL]); });
    },
  },
  'no-deal': {
    head: [0, 7],
    face(l) {
      // she is sorry, not angry: the brows go up in the middle, the lids are tired, and the mouth smiles a little
      folds(l, 73, -1);
      l.stroke([[309, 57.6], [313, 55.4], [320, 52.6]], 1, 1, brow, s); l.stroke([[325, 52.6], [331, 55.4], [335, 57.6]], 1, 1, brow, s);
      pixels(l, 310, 59, `
        ...sss.............sss...
        ..s...s...........s...s..
        .KKKKKKK.........KKKKKKK.
        KKWTKTWKK.......KKWTKTWKK
        ..WTTTW...........WTTTW..
        ...sss.............sss...
        .........................
        ..s...s...........s...s..
        ...sss.............sss...`);
      pixels(l, 316, 76, `
        DD.........DD
        ..DDDDDDDDD..
        .............
        ....sssss....`);
    },
    arms(l) {
      sleeve(l, [[299, 108], [289, 111], [280, 118], [275, 127], [279, 135], [289, 136], [303, 124]]);
      sleeve(l, [[345, 107], [354, 112], [363, 127], [368, 140], [364, 150], [352, 150], [344, 126]]);
      jewelBox(l, 324, 157);
      // on the left: the fingers bend over the edge of the lid and close it
      arm(l, [[283, 122], [286, 135], [307, 130], [306, 120]], 303, 119, `
        ......LLLLL...........
        ...LLLLLLLLLLL........
        .mLLLLLLLLLLLLLLL.....
        mLLLLLLLLLLLLLLLLLL...
        mLLLLLLLLLLLLLLLLLLL..
        mLLLLLLLLLLLLLLLLLLLL.
        mmLLLsLLLLsLLLLsLLLLL.
        mmLLLsLLLLsLLLLsLLLLLL
        .mLLLsLLLLsLLLLsLLsLLL
        ..LLLsLLLLsLLLLsLL.sLL
        ..mLLsLLLLsLLLLsLm..LL
        ...mm.LLLLsLLLm.m.....
        ......mLLm.mLm........
        .......mm..............`);
      cuff(l, [282, 122], [286, 136]);
      // on the right: it holds the box
      arm(l, [[358, 139], [361, 152], [347, 153], [346, 142]], 335, 142, `
        ......LLLLmm....
        ...LLLLLLLLmmm..
        .LLLLLLLLLLLmmm.
        LLLLLLLLLLLLLmmm
        .ssssssLLLLLLmmm
        .LLLLLLLLLLLmmmm
        LLLLLLLLLLLLmmmm
        .ssssssLLLLLmmmm
        .LLLLLLLLLLmmmmm
        ..LLLLLLLLmmmmm.
        ...ssssLLLmmmm..
        ....LLLLLmmmm...
        ......mmmmm.....`);
      cuff(l, [358, 138], [361, 152]);
    },
  },
};
