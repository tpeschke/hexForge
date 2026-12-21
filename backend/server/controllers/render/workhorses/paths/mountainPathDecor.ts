/**
 * Turn mountain path geometry into mountain decorations placed near the ridge.
 * Spur segments get smaller, removable sprites; the main spine gets larger ones.
 */
import { Mountain } from "@hexforge/common/interfaces/render/decor";
import { Layer, Piece, STRAIGHT_LENGTH, UNIT } from "@hexforge/common/interfaces/render/pathTypes";
import shadeColor from "../../colors/shadeColor";
import getRandom, { Rng } from "../../utils/getRandom";
import colorDictionary from "../../colors/colorDictionary";

/** Hex square size used by DisplayPath / DisplayHexDecoration. */
const HEX_SQUARE_W = 140;
const HEX_SQUARE_H = 133;
const CENTER_X = HEX_SQUARE_W / 2;
const CENTER_Y = HEX_SQUARE_H / 2;

/** Spacing between mountain sprites along a ridge, in path px. */
const SPACING = UNIT * 2.5;

interface Sample {
  x: number;
  y: number;
  angle: number;
  isSpur: boolean;
}

function midOfStraight(piece: Extract<Piece, { kind: "straight" }>, t: number): { x: number; y: number } {
  const len = STRAIGHT_LENGTH[piece.size];
  const rad = (piece.angle * Math.PI) / 180;
  return {
    x: piece.x + Math.sin(rad) * len * t,
    y: piece.y - Math.cos(rad) * len * t,
  };
}

/** Sample points along a polyline of path pieces, skipping hinges. */
function samplePieces(pieces: Piece[], isSpur: boolean): Sample[] {
  const out: Sample[] = [];
  for (const piece of pieces) {
    if (piece.kind !== "straight") continue;
    const len = STRAIGHT_LENGTH[piece.size];
    const steps = Math.max(1, Math.round(len / SPACING));
    for (let i = 0; i < steps; i++) {
      const t = (i + 0.5) / steps;
      out.push({ ...midOfStraight(piece, t), angle: piece.angle, isSpur });
    }
  }
  return out;
}

function tooClose(a: Sample, b: Sample, minDist: number): boolean {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy < minDist * minDist;
}

/** Nudge a sprite off the exact ridge point so peaks do not sit in one line. */
function offsetSample(rng: Rng, sample: Sample): { x: number; y: number } {
  const rad = (sample.angle * Math.PI) / 180;
  const along = getRandom(rng, -4, 4);
  const side = getRandom(rng, -9, 9);
  return {
    x: sample.x + Math.sin(rad) * along + Math.cos(rad) * side,
    y: sample.y - Math.cos(rad) * along + Math.sin(rad) * side,
  };
}

function toMountain(
  rng: Rng,
  hexIndex: number,
  sample: Sample,
  mountainColor: string
): Mountain {
  const isSpur = sample.isSpur;
  const size = isSpur ? getRandom(rng, 50, 60) : getRandom(rng, 70, 80);
  const placed = offsetSample(rng, sample);
  // Center the sprite near the path sample (path origin is hex-square centre).
  const left = CENTER_X + placed.x - size / 2;
  const top = CENTER_Y + placed.y - size / 2;

  const groundColor = colorDictionary.plants[getRandom(rng, 0, colorDictionary.plants.length - 1)]

  return {
    type: "mountain",
    imageIndex: getRandom(rng, 0, 2),
    hexIndex,
    size,
    top,
    left,
    color: shadeColor(mountainColor, getRandom(rng, -25, 25)),
    groundColor: groundColor,
    isFlipped: getRandom(rng, 0, 1) === 1,
    isRemovable: isSpur,
  };
}

/**
 * Build mountain decorations for one hex from its mountain path layers.
 * Hub + main routes → larger non-removable; spur geometry → smaller removable.
 */
export function mountainsFromPathLayers(
  layers: Layer[] | undefined,
  hexIndex: number,
  rng: Rng,
  mountainColor: string
): Mountain[] {
  if (!layers?.length) return [];

  const samples: Sample[] = [];

  for (const layer of layers) {
    const hubPiece = layer.routes
      .flat()
      .find((piece): piece is Extract<Piece, { kind: "straight" }> => piece.kind === "straight");
    samples.push({
      x: layer.hub.x,
      y: layer.hub.y,
      angle: hubPiece?.angle ?? 0,
      isSpur: false,
    });
    for (const route of layer.routes) {
      samples.push(...samplePieces(route, false));
    }
    for (const spur of layer.spurs ?? []) {
      samples.push(...samplePieces(spur, true));
    }
  }

  // Drop samples that sit too close to an earlier one. The wider gap keeps
  // about two thirds of the ridge sprites that the previous spacing produced.
  const kept: Sample[] = [];
  const minDist = UNIT * 2.55;
  for (const s of samples) {
    if (kept.some((k) => tooClose(k, s, minDist))) {
      // Prefer keeping a main-ridge sample over a spur when they collide.
      if (!s.isSpur) {
        const i = kept.findIndex((k) => tooClose(k, s, minDist) && k.isSpur);
        if (i >= 0) kept[i] = s;
      }
      continue;
    }
    kept.push(s);
  }

  return kept.map((s) => toMountain(rng, hexIndex, s, mountainColor));
}
