/** Painted-tile colours, plus gold, skin and wood. The whole pixel world uses only these. */
export const HEX = [
  '#120f2b', // 0 ink
  '#1b1a4a', // 1 night
  '#23307a', // 2 cobalt, deep
  '#2f4fb5', // 3 cobalt
  '#6f93e0', // 4 cobalt, light
  '#0f5c6b', // 5 turquoise, deep
  '#1f9aa0', // 6 turquoise
  '#74d3c4', // 7 turquoise, light
  '#f3f4ea', // 8 tile white
  '#b9c6d6', // 9 tile shade
  '#7f8fb0', // 10 tile dark
  '#7a1f24', // 11 bole red, deep
  '#cf3f2e', // 12 bole red
  '#f08a5d', // 13 bole red, light
  '#0f4a3a', // 14 emerald, deep
  '#1f8056', // 15 emerald
  '#5cbf7e', // 16 emerald, light
  '#6e4212', // 17 gold, deep
  '#c98a1c', // 18 gold
  '#f4c542', // 19 gold, bright
  '#fff1ae', // 20 gold, spark
  '#5b2b26', // 21 skin line
  '#a9613f', // 22 skin shade
  '#d8935f', // 23 skin
  '#f1bd8b', // 24 skin light
  '#3a1c2b', // 25 wood, dark
  '#6b3430', // 26 wood
  '#9a5540', // 27 wood, light
  '#c86a1e', // 28 ginger
  '#ee9b3a', // 29 ginger light
  '#5a5f80', // 30 silver hair, deep
  '#9aa3bf', // 31 silver hair
  '#d9deea', // 32 silver hair, light
] as const;

export const C = {
  ink: 0, night: 1, cobaltD: 2, cobalt: 3, cobaltL: 4, turqD: 5, turq: 6, turqL: 7,
  white: 8, whiteS: 9, whiteD: 10, redD: 11, red: 12, redL: 13, greenD: 14, green: 15, greenL: 16,
  goldD: 17, gold: 18, goldB: 19, spark: 20, skinLine: 21, skinS: 22, skin: 23, skinL: 24,
  woodD: 25, wood: 26, woodL: 27, ginger: 28, gingerL: 29, hairD: 30, hair: 31, hairL: 32,
} as const;
