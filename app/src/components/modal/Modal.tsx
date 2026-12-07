import type { JSX } from "react/jsx-runtime";
import "./modal.css";

interface Props {
  showModal: boolean;
  children: JSX.Element;
}

export default function Modal({ showModal = false, children }: Props) {
  if (!showModal) return <></>;

  return <div className="modal-shell">{children}</div>;
}
