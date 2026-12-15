import { useState } from "react";
import makeID from '@hexforge/common/utilities/makeID'
import type Label from "../interfaces/LabelInfo";
import type { LabelTypes } from "../interfaces/LabelInfo";

type HookReturn = [Label[], Function, Function, Function];

export default function labelHooks(): HookReturn {
  const [labels, setLabels] = useState<Label[]>([]);

  const addLabel = (type: LabelTypes) => {
    const newLabels = [
      ...labels,
      {
        id: makeID(10),
        labelString: "New Label",
        type,
        color: "white",
        top: 35,
        left: 35,
      } as Label,
    ];

    setLabels(newLabels);
  };

  const deleteLabel = (idToDelete: string) => {
    const newLabels = labels.filter(({ id }) => idToDelete !== id);
    setLabels(newLabels);
  };

  const editLabel = (id: string, newInfo: any) => {
    const newLabels = labels.map((label) => {
      if (label.id === id) {
        return {
          ...label,
          ...newInfo,
        };
      }
      return label;
    });

    setLabels(newLabels);
  };

  return [labels, addLabel, editLabel, deleteLabel];
}
