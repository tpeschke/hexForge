import "./Label.css";
import type { MouseEvent } from "react";
import type Label from "../../../interfaces/LabelInfo";

interface Props {
  label: Label;
  editLabel: Function;
  deleteLabel: Function;
  startDragging: (event: MouseEvent, label: Label) => void;
  dragging: boolean
}

const LEFT_MOUSE_BUTTON = 0;

export default function EditableLabel({
  label,
  editLabel,
  deleteLabel,
  startDragging,
  dragging
}: Props) {
  const { id, labelString, type, top, left, color } = label;

  const onMouseDown = (event: MouseEvent) => {
    // Never let a click on a label start painting the map
    event.stopPropagation();

    if (event.button !== LEFT_MOUSE_BUTTON) return;

    // Let the text input and buttons behave normally
    if ((event.target as HTMLElement).closest("input, button")) return;

    startDragging(event, label);
    event.preventDefault();
  };

  return (
    <div
      className="label editable"
      onMouseDown={onMouseDown}
      style={{
        top: `${top - 5}px`,
        left: `${left - 15}px`,
      }}
    >
      <div>
        <div id={id} className={"drag-circle" + (dragging ? ' dragging' : '')}>
          <i className="fa-regular fa-grip-lines"></i>
        </div>
        <input
          className={`${type} ${color}`}
          value={labelString}
          onChange={(event) =>
            editLabel(id, { labelString: event.target.value })
          }
        />
      </div>
      <div className="label-options">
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
          disabled={type === "h3"}
          className="h3"
          onClick={(_) => editLabel(id, { type: "h3" })}
        >
          H3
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
