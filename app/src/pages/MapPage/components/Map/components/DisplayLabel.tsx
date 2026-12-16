import "./Label.css";
import type Label from "../../../interfaces/LabelInfo";
import { colorOption, LabelTypes } from "../../../interfaces/LabelInfo";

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
      {getHeading(type, color, labelString)}
    </div >
  );
}

function getHeading(type: LabelTypes, color: colorOption, label: string) {
  if (type === 'h1') {
    return <h1 className={color}>{label}</h1>
  } else if (type === 'h2') {
    return <h2 className={color}>{label}</h2>
  } else if (type === 'h3') {
    return <h3 className={color}>{label}</h3>
  }
}