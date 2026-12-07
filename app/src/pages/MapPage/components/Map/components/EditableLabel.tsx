import "./Label.css";
import type Label from "../../../interfaces/LabelInfo";

interface Props {
  label: Label;
  editLabel: Function;
  deleteLabel: Function;
}

export default function EditableLabel({
  label,
  editLabel,
  deleteLabel,
}: Props) {
  const { id, labelString, type, top, left, color } = label;

  const trackMouse = (event: any) => {
    event.stopPropagation();

    const screen = document.getElementById("map-border")?.clientWidth ?? 0;
    const screenWithMargin = screen * 1.0361;
    const mapContainer = document.getElementById("map")?.clientWidth ?? 0;
    const leftOffset = Math.max(0, (screenWithMargin - mapContainer) / 2);

    const bannerOffset = 5 + 23 + 15 + 5;

    const y = event.clientY - bannerOffset;
    const x = event.clientX - leftOffset;

    editLabel(id, { top: y, left: x });
  };

  return (
    <div
      className="label editable"
      onMouseDown={(event) => event.stopPropagation()}
      onDragEnd={trackMouse}
      draggable="true"
      style={{
        top: `${top - 5}px`,
        left: `${left - 15}px`,
      }}
    >
      <div>
        <p id={id} className="drag-circle"></p>
        <input
          className={`${type} ${color}`}
          value={labelString}
          onChange={(event) =>
            editLabel(id, { labelString: event.target.value })
          }
        />
      </div>
      <div>
        <button
          disabled={type === "h1"}
          className="h1 edit-label-button-spacer"
          onClick={(_) => editLabel(id, { type: "h1" })}
        >
          H1
        </button>
        <button
          disabled={type === "h2"}
          className="h2"
          onClick={(_) => editLabel(id, { type: "h2" })}
        >
          H2
        </button>

        <button
          disabled={color === "black"}
          onClick={(_) => editLabel(id, { color: "black" })}
          className="color-choice black"
        >
          {" "}
        </button>
        <button
          disabled={color === "white"}
          onClick={(_) => editLabel(id, { color: "white" })}
          className="color-choice white"
        >
          {" "}
        </button>

        <button onClick={(_) => deleteLabel(id)} className="delete">
          X
        </button>
      </div>
    </div>
  );
}
