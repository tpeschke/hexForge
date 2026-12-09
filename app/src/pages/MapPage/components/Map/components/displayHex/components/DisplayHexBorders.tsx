import HexInfo from "../../../../../interfaces/HexInfo";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
}

export default function DisplayHexBorders({
    hex,
    hexesPerRow,
}: Props) {
    const { id, index, style } = hex;

    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const isOddColumn = Math.floor(index / hexesPerRow) % 2 === 1;
    const column =
        (index % hexesPerRow) +
        1 +
        Math.floor(index % hexesPerRow) +
        (isOddColumn ? 1 : 0);

    const left = (index % hexesPerRow) * 107 + (!isOddRow ? 53 : 0);
    const top = Math.floor(index / hexesPerRow) * 31;

    return (
        <div
            className="hex painting"
            style={{
                ...style,
                left: `${left}px`,
                top: `${top}px`,
            }}
        >
            {/* <p className="index">{index}</p> */}
        </div>
    )
}