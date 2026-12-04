export default interface Label {
  id: string;
  type: LabelTypes;
  labelString: string;
  color: colorOption;
  top: number;
  left: number;
}

export type LabelKey = keyof Label;

export type LabelTypes = "h1" | "h2";

export type colorOption = "white" | "black";
