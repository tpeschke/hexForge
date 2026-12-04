import { type Terrain, PLAINS } from "../../../interfaces/HexInterfaces/terrain";

export default function getFacings(background: Terrain): (0 | 1)[] {
  if (background === PLAINS) {
    return [0, 0, 0, 0, 0, 0];
  }

  let autoIndex = randomIntFromInterval(0, 5);

  return [...Array(6)].map((_, index) => {
    if (autoIndex === index) {
      return 0;
    }
    return getInOrOut() as 0 | 1;
  });
}

export function getInOrOut() {
  return Math.random() > 0.5 ? 1 : 0;
}

function randomIntFromInterval(min: number, max: number) {
  return Math.floor(Math.random() * (max - min + 1) + min);
}
