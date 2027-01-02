export function ago(iso: string) {
  const d = Math.floor((Date.now() - +new Date(iso)) / 86400_000);
  return d < 1 ? 'today' : d === 1 ? 'yesterday' : d < 30 ? `${d} days ago` : new Date(iso).toLocaleDateString('en-GB', d < 300 ? { day: 'numeric', month: 'short' } : { month: 'short', year: 'numeric' });
}
