import {
  MAP_LOAD_STEPS,
  MAP_LOAD_STEP_LABELS,
  type MapLoadStepStatus,
} from "./mapLoadSteps";
import { useMapLoad } from "./MapLoadContext";
import "./MapLoadingOverlay.css";

function statusIcon(status: MapLoadStepStatus) {
  if (status === "done") return "fa-solid fa-check";
  if (status === "active") return "fa-solid fa-spinner fa-spin";
  return "fa-regular fa-circle";
}

export default function MapLoadingOverlay() {
  const { statuses, error, isMapReady } = useMapLoad();

  if (isMapReady && !error) return null;

  return (
    <div className="map-loading-overlay" aria-live="polite" aria-busy={!error}>
      <div className="map-loading-panel">
        <h2 className="map-loading-title">Rendering map</h2>
        {error ? (
          <p className="map-loading-error">{error}</p>
        ) : (
          <ol className="map-loading-steps">
            {MAP_LOAD_STEPS.map((step) => {
              const status = statuses[step];
              return (
                <li
                  key={step}
                  className={`map-loading-step map-loading-step--${status}`}
                >
                  <i className={statusIcon(status)} aria-hidden="true" />
                  <span>{MAP_LOAD_STEP_LABELS[step]}</span>
                </li>
              );
            })}
          </ol>
        )}
      </div>
    </div>
  );
}
