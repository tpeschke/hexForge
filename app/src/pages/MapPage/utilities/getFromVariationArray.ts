export default function getFromVariationArray<Type>(array: Type[]): Type {
  return array[Math.floor(Math.random() * array.length)];
}
