import { type TerrainBorderDictionary } from "./OverlayTerrainDictionary";

interface SpecialBorderDictionary {
  "00": TerrainBorderDictionary;
  "10": TerrainBorderDictionary;
  "11": TerrainBorderDictionary;
  "01": TerrainBorderDictionary;
}

const waterBorderDictionary: SpecialBorderDictionary = {
  "00": {
    se: ["https://imgur.com/6HIIito", "https://imgur.com/MsvUeLS"],
    s: ["https://imgur.com/9QuqC3O", "https://imgur.com/K4mJ2jD"],
    n: ["https://imgur.com/nF4l0Bt", "https://imgur.com/1G4f4TQ"],
    ne: ["https://imgur.com/6ry9wpI"],
    sw: ["https://imgur.com/3w6rU6Y"],
    nw: ["https://imgur.com/PWDFNOS", "https://imgur.com/HmoHG01"],
  },
  "10": {
    se: ["https://imgur.com/6HIIito", "https://imgur.com/MsvUeLS"],
    s: ["https://imgur.com/9QuqC3O", "https://imgur.com/K4mJ2jD"],
    n: ["https://imgur.com/nF4l0Bt", "https://imgur.com/1G4f4TQ"],
    ne: ["https://imgur.com/6ry9wpI"],
    sw: ["https://imgur.com/3w6rU6Y"],
    nw: ["https://imgur.com/PWDFNOS", "https://imgur.com/HmoHG01"],
  },
  "11": {
    se: ["https://imgur.com/6HIIito", "https://imgur.com/MsvUeLS"],
    s: ["https://imgur.com/9QuqC3O", "https://imgur.com/K4mJ2jD"],
    n: ["https://imgur.com/nF4l0Bt", "https://imgur.com/1G4f4TQ"],
    ne: ["https://imgur.com/6ry9wpI"],
    sw: ["https://imgur.com/3w6rU6Y"],
    nw: ["https://imgur.com/PWDFNOS", "https://imgur.com/HmoHG01"],
  },
  "01": {
    se: ["https://imgur.com/6HIIito", "https://imgur.com/MsvUeLS"],
    s: ["https://imgur.com/9QuqC3O", "https://imgur.com/K4mJ2jD"],
    n: ["https://imgur.com/nF4l0Bt", "https://imgur.com/1G4f4TQ"],
    ne: ["https://imgur.com/6ry9wpI"],
    sw: ["https://imgur.com/3w6rU6Y"],
    nw: ["https://imgur.com/PWDFNOS", "https://imgur.com/HmoHG01"],
  },
};

export default waterBorderDictionary;
