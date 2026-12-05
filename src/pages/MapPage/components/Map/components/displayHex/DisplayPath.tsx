import "../Hex.css";
import type HexInfo from "../../../../interfaces/HexInfo";
import RenderPath from "./components/path/RenderPath";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
}

export default function DisplayPath({ hex, hexesPerRow }: Props) {
    const { index, groundCover } = hex;

    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const left = (index % hexesPerRow) * 108 + (!isOddRow ? 13 : -41);
    const top = Math.floor(index / hexesPerRow) * 31 - 35;

    if (!groundCover.paths) {
        return null;
    }

    return (
        <div
            className="square path"
            style={{
                left: `${left}px`,
                top: `${top}px`
            }}
        >
            <RenderPath paths={groundCover.paths} hexIndex={`${index}`} />
        </div >
    );
}