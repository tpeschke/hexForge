import {
  COASTLINE_LEVELS,
  DEFAULT_COASTLINE,
  type CoastlineRoughness,
} from "@hexforge/common/interfaces/hexInnards/coastline";

interface Props {
  coastlineToPaint: CoastlineRoughness | null;
  toggleCoastline: (roughness: CoastlineRoughness | null) => void;
}

export default function CoastlineTab({
  coastlineToPaint,
  toggleCoastline,
}: Props) {
  return (
    <div className="coastline-tab">
      <div className="coastline-levels">
        {COASTLINE_LEVELS.map((level) => (
          <button
            key={level}
            type="button"
            className="coastline-level"
            disabled={coastlineToPaint === level}
            onClick={() => toggleCoastline(level)}
            title={
              level === 1
                ? "1 — smooth / straight"
                : level === 10
                  ? "10 — heavily fjorded"
                  : level === DEFAULT_COASTLINE
                    ? `${level} — default look`
                    : `Coastline roughness ${level}`
            }
          >
            {level}
          </button>
        ))}
      </div>
      <p>
        1 is smooth and straight; 10 is heavily fjorded. Paint water edges by
        facing (click near the shore). Islands get one value for the whole
        island.
      </p>
    </div>
  );
}
