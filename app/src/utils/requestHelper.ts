export async function getHelper(url: string) {
  const response = await fetch(url);
  return await response.json();
}

export async function postHelper(url: string, body: any) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(body)
  });
  return await response.json();
}