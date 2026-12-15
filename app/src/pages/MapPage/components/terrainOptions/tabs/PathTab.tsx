import { PathTypeObject } from "@hexforge/common/interfaces/hex";
import type { PathObject } from "../../../hooks/hexHooks";

interface Props {
  isPaintingPath: PathObject | null;
  togglePath: Function;
}

interface PathOption {
  option: keyof PathTypeObject;
  label: string;
}

export default function PathTab({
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
                    isPaintingPath?.type === option)
                }
                onClick={(_) => togglePath({ action: "add", type: option })}
              >
                {label}
              </button>
              <button
                disabled={
                  (isPaintingPath?.action === "delete" &&
                    isPaintingPath?.type === option)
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
      <p>
        Paths on an edge hex will automatically go off the edge on display if
        they terminate
      </p>
    </>
  );
}
