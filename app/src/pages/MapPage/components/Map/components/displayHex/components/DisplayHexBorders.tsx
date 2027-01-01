import HexInfo from "@hexforge/common/interfaces/hex";

interface Props {
    hex: HexInfo;
    hexesPerRow: number;
    showHexPosition: boolean
}

export default function DisplayHexBorders({
    hex,
    hexesPerRow,
    showHexPosition
}: Props) {
    const { index } = hex;

    const isOddRow = Math.ceil((index + 1) / hexesPerRow) % 2;

    const isOddColumn = Math.floor(index / hexesPerRow) % 2 === 1;
    const column =
        (index % hexesPerRow) +
        1 +
        Math.floor(index % hexesPerRow) +
        (isOddColumn ? 1 : 0);
    const row = Math.floor(index / 14) + 1;

    const left = (index % hexesPerRow) * 107 + (!isOddRow ? 53 : 0);
    const top = Math.floor(index / hexesPerRow) * 31;

    return (
        <div
            className="hex display-hex-border"
            style={{
                left: `${left}px`,
                top: `${top}px`,
            }}
        >
            {/* <p className="index">{index}</p> */}
            {showHexPosition && (
                <p className="hex-number">
                    {column} - {row}
                </p>
            )}
        </div>
    )
}