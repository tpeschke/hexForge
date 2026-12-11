export type Rng = () => number; // returns [0, 1), like Math.random

export const createRng = (seed: number): Rng => {
    let a = seed >>> 0;
    return () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
};

const getRandom = (rng: Rng = Math.random, min: number | number[], max?: number) => {
    if (typeof min === 'number' && max) {
        return Math.floor(rng() * (max - min + 1)) + min
    } else if (Array.isArray(min)) {
        const randomElement = Math.floor(rng() * min.length)
        return min[randomElement];
    }
    return 0;
};

export default getRandom;