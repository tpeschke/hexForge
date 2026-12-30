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

/** Channel center in sprite pixels, from the start opening to the end opening. */
export type ChannelPoint = readonly [number, number];

export interface StraightSprite {
  id: string;
  src: string;
  width: number;
  height: number;
  start: SpritePort;
  end: SpritePort;
  center: readonly ChannelPoint[];
  /** Half the channel width, in sprite pixels. */
  half: number;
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
  center: readonly ChannelPoint[];
  /** Half the channel width, in sprite pixels. */
  half: number;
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
    half: 3.3,
    center: [[31.3, 6.3], [31, 13], [31, 17.3], [32, 21.3], [34.3, 24.7], [37.1, 28.3], [39.2, 32], [39.3, 36.3], [38.7, 42], [32.9, 43.8], [28, 44.7], [26.3, 50.3], [26, 55.2], [28, 58.7], [31.9, 60.1], [36.9, 60.4], [40.9, 61], [44.8, 62.7], [49.4, 66.6], [52.6, 71.8], [53.1, 76.4], [52.7, 80.6], [51.6, 84.6], [47.2, 88.2], [42.4, 89.9], [38.6, 89.8], [34.9, 88.2], [31.1, 84.2], [28.3, 81.3], [25.1, 77.9], [22.3, 74.8], [17.3, 73.9], [13.1, 74.7], [10, 77.8], [8, 82.4], [6.7, 88.2], [6.4, 92.3], [8.4, 98.6], [10.3, 102.7], [14, 105.7], [19.8, 106.1], [24, 105.7], [28, 104.7], [32, 104.7], [37.1, 104.8], [38, 111], [37.9, 115], [36.1, 118], [35, 122.7], [35.3, 126.7], [36.3, 130.7], [36.3, 136]],
  },
  {
    id: "straight1",
    src: straight1,
    width: 45,
    height: 179,
    start: { x: 22.0, y: 7.0, out: 0 },
    end: { x: 26.0, y: 171.0, out: 180 },
    half: 4.3,
    center: [[23, 11], [23.9, 15], [26, 18.3], [27.3, 22], [30, 25.3], [27.7, 31.7], [23.6, 35.2], [18, 36.3], [14.7, 39], [12.1, 42.1], [10.1, 47.1], [9.8, 52.1], [13.1, 56.7], [18.8, 59.1], [22.4, 60], [27, 61.3], [30.6, 62.9], [31.7, 66.9], [31.7, 71.7], [28.9, 77.9], [27, 81.3], [23.4, 84], [20.7, 87.3], [17.3, 92.4], [15.8, 97.3], [16.8, 101.4], [19.4, 104.7], [21.9, 108], [24.7, 111], [26.4, 114.8], [27.6, 121], [27.7, 125.3], [27, 129.3], [25.9, 134.7], [25, 140.3], [24.2, 144.3], [23.1, 148.7], [22, 154.3], [23.3, 158.3], [25.4, 161.9], [25.7, 166], [25.7, 167]],
  },
  {
    id: "straight2",
    src: straight2,
    width: 60,
    height: 92,
    start: { x: 27.0, y: 7.0, out: 0 },
    end: { x: 25.5, y: 84.0, out: 180 },
    half: 4.1,
    center: [[26.7, 9.3], [26, 13.3], [27.9, 19.7], [29.8, 23.4], [35.6, 24.1], [39.7, 26], [44.1, 26.7], [46.7, 29.8], [47.7, 33.7], [47.4, 38.7], [46.3, 44.3], [41.3, 46.6], [37.3, 47], [33.4, 45.6], [29.7, 44.3], [25.7, 43], [21.7, 41.7], [17.7, 42], [13.2, 42.7], [9.6, 45.2], [7.7, 51.3], [7.7, 57], [10, 60.3], [16, 63.7], [21.9, 66.6], [26.2, 68.2], [28.3, 71.7], [27.7, 75.7], [27.2, 79.7], [27, 80]],
  },
  {
    id: "straight3",
    src: straight3,
    width: 46,
    height: 94,
    start: { x: 21.0, y: 7.0, out: 0 },
    end: { x: 26.0, y: 86.0, out: 180 },
    half: 4.1,
    center: [[23.7, 10.7], [25, 14.7], [25, 19], [24, 22.3], [18.2, 23.7], [14.2, 24.7], [12, 29.3], [12, 33.7], [16.6, 37.3], [19.2, 40.7], [22.4, 43.3], [26.6, 44.3], [28.7, 48.1], [30.4, 52], [30.8, 57.3], [29.3, 63.2], [26, 65.7], [23.6, 69.3], [23, 74.9], [23.1, 79], [24.7, 82]],
  },
  {
    id: "straight4",
    src: straight4,
    width: 49,
    height: 180,
    start: { x: 13.5, y: 7.0, out: 0 },
    end: { x: 17.5, y: 172.0, out: 180 },
    half: 3.6,
    center: [[11.3, 11], [11.3, 16.3], [13.2, 19.9], [17.9, 22.1], [21.6, 24.3], [24.9, 28.3], [26.9, 31.8], [27, 36], [26.3, 40.1], [23.3, 42.8], [19, 46], [14.9, 49.4], [10.7, 54], [10.6, 60.7], [10.8, 66.7], [12, 70.6], [12.7, 75.3], [14, 79.7], [15.2, 83.7], [14.9, 88.7], [14, 94.3], [11.2, 97.9], [9.6, 101.9], [8.7, 107], [12.3, 110.7], [18.2, 112], [22.1, 109.8], [25.3, 106.3], [29.2, 105.8], [32.4, 108.7], [34.9, 112.1], [36, 116], [35.7, 120.1], [34.1, 125.8], [30.8, 128.7], [27.2, 130.6], [21.4, 133.3], [16, 135.7], [15, 139.7], [15, 143.7], [16.8, 148.8], [18.7, 152.7], [18, 156.7], [17.8, 163.2], [17.4, 167.9], [17.7, 171.3]],
  },
  {
    id: "straight5",
    src: straight5,
    width: 31,
    height: 88,
    start: { x: 13.5, y: 7.0, out: 0 },
    end: { x: 15.5, y: 80.0, out: 180 },
    half: 4.0,
    center: [[12.7, 10.3], [11.3, 14.1], [12.9, 20.7], [14.2, 24.4], [17.3, 28.7], [18.4, 33.3], [18.3, 37.3], [16.2, 40.7], [12.7, 46.9], [11.6, 51.1], [13.1, 54.9], [14, 56.3], [17.7, 61.8], [19.9, 65.1], [20.6, 69], [17.9, 75], [16.7, 77.7]],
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
    half: 5.3,
    center: [[21.3, 10.7], [21.3, 17.3], [21.3, 23.3], [21, 27.3], [21, 31.7], [21, 34.3], [19.8, 38.3], [18, 42], [15.9, 45.3], [13.1, 48.3], [10.7, 52], [8.7, 55.7], [8.7, 59.7], [8.7, 65.7], [10, 69.6], [14, 70.4], [20, 71], [25.2, 70.9], [30, 70.7], [34, 70], [38, 69.3], [41.9, 70.9], [45.8, 72.4], [50, 73], [54, 73.4], [60, 73.7], [64.1, 73.3], [68, 72.3], [71.9, 73.1], [73.3, 73.7]],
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
    half: 5.4,
    center: [[11.3, 10.3], [11.7, 14.3], [11.7, 20.6], [11.9, 25.4], [12.3, 30], [13, 34], [14.3, 38.7], [16.3, 43.7], [18.3, 47.7], [19.4, 51.6], [22.4, 55.9], [25, 59.3], [28, 62.4], [31, 65.2], [34, 68], [37.6, 70.7], [41.3, 72.2], [44.7, 73]],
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
    half: 3.6,
    center: [[11.7, 70], [12.3, 66.1], [11.7, 60.3], [10.9, 56.3], [10, 52.3], [8.1, 46.7], [7, 42.7], [6.9, 36], [6.8, 32], [8.7, 25.3], [9.9, 21.4], [11.9, 17.7], [14.4, 14.7], [18.4, 13.6], [22.3, 12.7], [27.4, 11.9], [33.3, 13.1], [37.1, 15.3], [40.3, 17.9], [43.8, 21.3], [46, 24.7], [47.1, 28.8], [47.3, 33.7], [46.7, 39.6], [44.7, 44.1], [42.6, 47.9], [41.4, 51.9], [42.7, 55.7], [45.6, 58.4], [47, 62]],
  },
];

export const RIVER_SPRITE_SOURCES = [
  ...STRAIGHT_SPRITES.map((sprite) => sprite.src),
  ...HINGE_SPRITES.map((sprite) => sprite.src),
];

export function straightLength(sprite: StraightSprite): number {
  return Math.hypot(sprite.end.x - sprite.start.x, sprite.end.y - sprite.start.y);
}

export function channelEnds(center: readonly ChannelPoint[], flip: boolean): [PointLike, PointLike] {
  const first = flip ? center[center.length - 1] : center[0];
  const last = flip ? center[0] : center[center.length - 1];
  return [
    { x: first[0], y: first[1] },
    { x: last[0], y: last[1] },
  ];
}

interface PointLike {
  x: number;
  y: number;
}
