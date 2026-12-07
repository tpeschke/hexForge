import type { PathObject } from "../../../hooks/hexHooks";
import type { PathTypes } from "../../../interfaces/HexInfo";

interface Props {
  displayMap: boolean;
  isPaintingPath: PathObject | null;
  togglePath: Function;
}

interface PathOption {
  option: PathTypes;
  label: string;
}

export default function PathTab({
  displayMap,
  isPaintingPath,
  togglePath,
}: Props) {
  const pathOptions: PathOption[] = [
    { option: 'rivers', label: "Rivers" },
    { option: 'roads', label: "Roads" },
  ];

  return (
    <>
      <div>
        {pathOptions.map(({ option, label }) => {
          return (
            <div key={option}>
              <button
                disabled={
                  (isPaintingPath?.action === "add" &&
                    isPaintingPath?.type === option) ||
                  displayMap
                }
                onClick={(_) => togglePath({ action: "add", type: option })}
              >
                {label}
              </button>
              <button
                disabled={
                  (isPaintingPath?.action === "delete" &&
                    isPaintingPath?.type === option) ||
                  displayMap
                }
                onClick={(_) => togglePath({ action: "delete", type: option })}
                className="delete"
              >
                Remove {label}
              </button>
            </div>
          );
        })}
      </div>
      <p className={displayMap ? "disabled" : ""}>
        Paths on an edge hex will automatically go off the edge on display if
        they terminate
      </p>
    </>
  );
}
