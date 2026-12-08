import "./Label.css";
import type Label from "../../../interfaces/LabelInfo";

interface Props {
  label: Label;
}

export default function DisplayLabel({ label }: Props) {
  const { id, labelString, type, top, left, color } = label;

  return (
    <div
      id={id}
      className="label"
      style={{
        top: `${top - 5}px`,
        left: `${left + 10}px`,
        color,
      }}
    >
      {type === "h1" ? (
        <h1 className={color}>{labelString}</h1>
      ) : (
        <h2 className={color}>{labelString}</h2>
      )}
    </div>
  );
}
