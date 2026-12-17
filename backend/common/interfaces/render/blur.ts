export default interface Blur {
    imageObject: 'blurImages' | 'textureImages',
    blurImageIndex: number,
    size: number,
    top: string,
    left: string,
    opacity: number,
    color: string,
    blur: number,
    isFlipped: boolean,
    rotate: number,
}