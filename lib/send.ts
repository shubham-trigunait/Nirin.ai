/** Small helper for the app's own API. Resolves to the reply, or throws a message that can be shown as it is. */
export async function send(path: string, body: unknown, method = 'POST'): Promise<any> {
  let res: Response;
  try { res = await fetch(path, { method, headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); }
  catch { throw new Error('No connection. Check your internet and try again.'); }
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error(data?.error ?? 'That did not work. Try again in a moment.');
  return data;
}
