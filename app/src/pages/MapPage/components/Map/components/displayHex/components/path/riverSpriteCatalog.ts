import straight0 from "./images/straights/straight0.svg";
import straight1 from "./images/straights/straight1.svg";
import straight2 from "./images/straights/straight2.svg";
import straight3 from "./images/straights/straight3.svg";
import straight4 from "./images/straights/straight4.svg";
import straight5 from "./images/straights/straight5.svg";
import hinge0 from "./images/hinges/hinge0.svg";
import hinge1 from "./images/hinges/hinge1.svg";
import hinge2 from "./images/hinges/hinge2.svg";
import fork3way0 from "./images/forks/fork3way0.svg";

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

export interface ForkSprite {
  id: string;
  src: string;
  width: number;
  height: number;
  junction: { x: number; y: number };
  ports: [SpritePort, SpritePort, SpritePort];
}

/**
 * Width scale for river sprites. Native channels are about 8px across, so this
 * keeps a drawn river close to the old 6px stroke. Length is fitted separately
 * so short hex runs still meet.
 */
export const RIVER_SCALE = 0.58;

export const STRAIGHT_SPRITES: StraightSprite[] = [
  { id: "straight0", src: straight0, width: 31, height: 88, start: { x: 13.7, y: 7.0, out: 0 }, end: { x: 15.6, y: 80.8, out: 180 } },
  { id: "straight1", src: straight1, width: 63, height: 143, start: { x: 31.2, y: 7.0, out: 0 }, end: { x: 36.5, y: 135.8, out: 180 } },
  { id: "straight2", src: straight2, width: 45, height: 179, start: { x: 22.3, y: 7.0, out: 0 }, end: { x: 26.4, y: 170.8, out: 180 } },
  { id: "straight3", src: straight3, width: 60, height: 92, start: { x: 27.3, y: 7.2, out: 0 }, end: { x: 26.2, y: 84.2, out: 180 } },
  { id: "straight4", src: straight4, width: 46, height: 94, start: { x: 21.6, y: 7.5, out: 0 }, end: { x: 26.7, y: 86.5, out: 180 } },
  { id: "straight5", src: straight5, width: 49, height: 180, start: { x: 14.5, y: 7.0, out: 0 }, end: { x: 17.7, y: 172.0, out: 180 } },
];

export const HINGE_SPRITES: HingeSprite[] = [
  {
    id: "hinge0",
    src: hinge0,
    width: 84,
    height: 87,
    ports: [
      { x: 21.0, y: 7.0, out: 0 },
      { x: 77.2, y: 75.0, out: 100 },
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
      { x: 11.8, y: 7.0, out: 0 },
      { x: 48.5, y: 73.8, out: 128 },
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
      { x: 11.3, y: 74.5, out: 185 },
      { x: 49.0, y: 66.0, out: 169 },
    ],
    bend: { x: 28, y: 16 },
    turn: 164,
  },
];

export const FORK_SPRITE: ForkSprite = {
  id: "fork3way0",
  src: fork3way0,
  width: 154,
  height: 115,
  junction: { x: 73.6, y: 84.1 },
  ports: [
    { x: 73.3, y: 7.2, out: 0 },
    { x: 146.8, y: 103.8, out: 105 },
    { x: 7.8, y: 108.9, out: 249 },
  ],
};

export const RIVER_SPRITE_SOURCES = [
  ...STRAIGHT_SPRITES.map((sprite) => sprite.src),
  ...HINGE_SPRITES.map((sprite) => sprite.src),
  FORK_SPRITE.src,
];

export function straightLength(sprite: StraightSprite): number {
  return Math.hypot(sprite.end.x - sprite.start.x, sprite.end.y - sprite.start.y);
}
