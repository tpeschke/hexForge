interface Props {
    showHexOnDisplay: boolean,
    setShowHexOnDisplay: Function
}

export default function DisplayOptions({ showHexOnDisplay, setShowHexOnDisplay }: Props) {
    return (
        <div className="tab-to-display">
            <div>
                <div>
                    <button onClick={_=>setShowHexOnDisplay(!showHexOnDisplay)}>
                        {showHexOnDisplay ? 'Hide' : 'Show'} Hexes
                    </button>
                </div>
            </div>
        </div>
    )
}