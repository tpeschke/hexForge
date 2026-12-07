export async function getHelper(url: string) {
  const response = await fetch(url);
  return await response.json();
}
