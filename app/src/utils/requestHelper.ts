export async function getHelper(url: string) {
  const response = await fetch('http://localhost:5173' + url);
  return await response.json();
}
