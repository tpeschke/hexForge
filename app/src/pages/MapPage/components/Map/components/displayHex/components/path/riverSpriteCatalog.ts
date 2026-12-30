import straight0 from "./images/straights/straight0.svg";
import straight1 from "./images/straights/straight1.svg";
import straight2 from "./images/straights/straight2.svg";
import straight3 from "./images/straights/straight3.svg";
import straight4 from "./images/straights/straight4.svg";
import straight5 from "./images/straights/straight5.svg";
import hinge0 from "./images/hinges/hinge0.svg";
import hinge1 from "./images/hinges/hinge1.svg";
import hinge2 from "./images/hinges/hinge2.svg";

export interface SpritePort {
  x: number;
  y: number;
  /** Outward heading in degrees clockwise from up. */
  out: number;
}

export interface StraightSprite {
  id: string;
  src: string;
  width: number;
  height: number;
  start: SpritePort;
  end: SpritePort;
  /** Channel center x at each sampled y, from the top opening to the bottom opening. */
  center: readonly (readonly [number, number])[];
}

export interface HingeSprite {
  id: string;
  src: string;
  width: number;
  height: number;
  ports: [SpritePort, SpritePort];
  bend: { x: number; y: number };
  /** Direction change of the channel, in degrees. */
  turn: number;
}

/**
 * Width scale for river sprites. Native channels are about 8px across, so this
 * keeps a drawn river close to the old 6px stroke. Length is fitted separately
 * so short hex runs still meet.
 */
export const RIVER_SCALE = 0.58;

export const STRAIGHT_SPRITES: StraightSprite[] = [
  {
    id: "straight0",
    src: straight0,
    width: 63,
    height: 143,
    start: { x: 30.5, y: 7.0, out: 0 },
    end: { x: 36.5, y: 136.0, out: 180 },
    center: [[4, 31], [8, 30.5], [12, 30.5], [16, 30.5], [20, 31.5], [24, 34], [28, 37], [32, 39], [36, 40], [40, 37.5], [44, 33], [48, 25.5], [52, 25.5], [56, 26], [60, 36.5], [64, 46.5], [68, 52], [72, 52.5], [76, 53], [80, 53], [84, 51.5], [88, 41.5], [92, 40.5], [96, 6.5], [100, 9], [104, 23.5], [108, 21.5], [112, 38], [116, 36.5], [120, 35.5], [124, 34.5], [128, 35], [132, 36.5], [136, 36.5]],
  },
  {
    id: "straight1",
    src: straight1,
    width: 45,
    height: 179,
    start: { x: 22.0, y: 7.0, out: 0 },
    end: { x: 26.0, y: 171.0, out: 180 },
    center: [[4, 21.5], [8, 22], [12, 23], [16, 26], [20, 27], [24, 28.5], [28, 29.5], [32, 23.5], [36, 20.5], [40, 14.5], [44, 11.5], [48, 9], [52, 8.5], [56, 14], [60, 23], [64, 29.5], [68, 32], [72, 31], [76, 29.5], [80, 26.5], [84, 24.5], [88, 19.5], [92, 16], [96, 15], [100, 17], [104, 19.5], [108, 22.5], [112, 23.5], [116, 26.5], [120, 28], [124, 27.5], [128, 27], [132, 26], [136, 25.5], [140, 24.5], [144, 24], [148, 22.5], [152, 21.5], [156, 22.5], [160, 23], [164, 25.5], [168, 25.5], [172, 25.5]],
  },
  {
    id: "straight2",
    src: straight2,
    width: 60,
    height: 92,
    start: { x: 27.0, y: 7.0, out: 0 },
    end: { x: 25.5, y: 84.0, out: 180 },
    center: [[4, 27], [8, 26.5], [12, 26], [16, 25.5], [20, 35], [24, 37], [28, 39], [32, 47.5], [36, 47.5], [40, 47], [44, 26.5], [48, 7.5], [52, 6.5], [56, 7], [60, 10.5], [64, 19], [68, 24.5], [72, 28], [76, 27.5], [80, 27], [84, 25.5]],
  },
  {
    id: "straight3",
    src: straight3,
    width: 46,
    height: 94,
    start: { x: 21.0, y: 7.0, out: 0 },
    end: { x: 26.0, y: 86.0, out: 180 },
    center: [[4, 20], [8, 21.5], [12, 23.5], [16, 26.5], [20, 22.5], [24, 21], [28, 19], [32, 11.5], [36, 15], [40, 19.5], [44, 22], [48, 28], [52, 29.5], [56, 31.5], [60, 32], [64, 26.5], [68, 23.5], [72, 22.5], [76, 22.5], [80, 23.5], [84, 25.5], [88, 27]],
  },
  {
    id: "straight4",
    src: straight4,
    width: 49,
    height: 180,
    start: { x: 13.5, y: 7.0, out: 0 },
    end: { x: 17.5, y: 172.0, out: 180 },
    center: [[4, 16.5], [8, 12.5], [12, 10.5], [16, 11.5], [20, 16], [24, 19], [28, 25], [32, 26.5], [36, 27.5], [40, 26], [44, 21.5], [48, 17], [52, 11], [56, 10], [60, 10.5], [64, 10.5], [68, 11], [72, 12], [76, 13], [80, 14], [84, 15], [88, 15.5], [92, 14.5], [96, 12], [100, 9.5], [104, 8], [108, 9], [112, 15], [116, 36], [120, 36], [124, 34], [128, 29], [132, 23], [136, 19.5], [140, 14.5], [144, 14.5], [148, 16], [152, 18], [156, 17.5], [160, 17.5], [164, 17.5], [168, 17], [172, 17.5]],
  },
  {
    id: "straight5",
    src: straight5,
    width: 31,
    height: 88,
    start: { x: 13.5, y: 7.0, out: 0 },
    end: { x: 15.5, y: 80.0, out: 180 },
    center: [[4, 13.5], [8, 12.5], [12, 11.5], [16, 11], [20, 12], [24, 14], [28, 17], [32, 18.5], [36, 18], [40, 16], [44, 13.5], [48, 11], [52, 11.5], [56, 13.5], [60, 16.5], [64, 19], [68, 20.5], [72, 19], [76, 17], [80, 15.5], [84, 14.5]],
  },
];

export const HINGE_SPRITES: HingeSprite[] = [
  {
    id: "hinge0",
    src: hinge0,
    width: 84,
    height: 87,
    ports: [
      { x: 21.0, y: 7.0, out: 0 },
      { x: 77.0, y: 74.5, out: 100 },
    ],
    bend: { x: 23, y: 71 },
    turn: 80,
  },
  {
    id: "hinge1",
    src: hinge1,
    width: 57,
    height: 81,
    ports: [
      { x: 11.5, y: 7.0, out: 0 },
      { x: 48.0, y: 73.5, out: 128 },
    ],
    bend: { x: 27, y: 42 },
    turn: 52,
  },
  {
    id: "hinge2",
    src: hinge2,
    width: 57,
    height: 82,
    ports: [
      { x: 10.5, y: 74.0, out: 185 },
      { x: 49.0, y: 66.0, out: 169 },
    ],
    bend: { x: 28, y: 16 },
    turn: 164,
  },
];

export const RIVER_SPRITE_SOURCES = [
  ...STRAIGHT_SPRITES.map((sprite) => sprite.src),
  ...HINGE_SPRITES.map((sprite) => sprite.src),
];

export function straightLength(sprite: StraightSprite): number {
  return Math.hypot(sprite.end.x - sprite.start.x, sprite.end.y - sprite.start.y);
}
