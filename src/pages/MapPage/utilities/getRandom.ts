const getRandom = (min: number, max: number) => {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

export default getRandom;

export const getRandomWeighted = (weights: number[]) => {
    const randomElement = getRandom(0, weights.length - 1);
    return weights[randomElement];
}