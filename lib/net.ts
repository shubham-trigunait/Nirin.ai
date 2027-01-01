import { lookup as dns } from 'node:dns';
import { request as http } from 'node:http';
import { request as https } from 'node:https';
import { BlockList, isIP } from 'node:net';
import { createBrotliDecompress, createGunzip, createInflate } from 'node:zlib';

const no = new BlockList();
for (const [a, n] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.88.99.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]] as const) no.addSubnet(a, n, 'ipv4');
// Addresses that wrap an IPv4 one, or are reserved.
for (const [a, n] of [['2001::', 23], ['2001:db8::', 32], ['2002::', 16], ['3fff::', 20]] as const) no.addSubnet(a, n, 'ipv6');

export function isPrivateIp(ip: string): boolean {
  const v4 = ip.replace(/^::ffff:(?=\d+\.)/i, '');
  if (isIP(v4) === 4) return no.check(v4, 'ipv4');
  return isIP(ip) !== 6 || !/^[23]/.test(ip) || no.check(ip, 'ipv6'); // public IPv6 space is 2000::/3
}

class Refused extends Error {}
const LIMIT = 3_000_000;
type Reply = { status: number; location: string | null; text: string };

/**
 * One request to an address someone else chose. The name is looked up and checked as part of connecting, so it cannot
 * point somewhere safe for the check and somewhere private for the request. Only ordinary web ports, and at most 3 MB once unpacked.
 */
function ask(u: URL, method: 'GET' | 'HEAD'): Promise<Reply> {
  return new Promise((ok, fail) => {
    const host = u.hostname.replace(/^\[|\]$/g, ''), web = u.protocol === 'https:' ? https : http;
    if (!/^https?:$/.test(u.protocol)) return fail(new Error('Only web links are supported'));
    if (u.username || u.password || (u.port && !['80', '443'].includes(u.port)) || (isIP(host) && isPrivateIp(host))) return fail(new Refused('That address is not public'));
    const req = web(u, {
      method, agent: false, signal: AbortSignal.timeout(15_000),
      headers: { 'user-agent': 'NirinBot/1.0 (+https://nirin.in/about)', accept: 'application/rss+xml, application/atom+xml, text/html, */*;q=0.8', 'accept-encoding': 'gzip, br' },
      lookup: (name, options, done: any) => dns(name, { ...options, all: true }, (e, found) => {
        if (e) return done(e);
        if (!found.length || found.some((f) => isPrivateIp(f.address))) return done(new Refused('That address is not public'));
        if (options.all) done(null, found); else done(null, found[0].address, found[0].family);
      }),
    }, (res) => {
      const status = res.statusCode ?? 0, location = res.headers.location ?? null;
      if (method === 'HEAD' || (status >= 300 && status < 400) || status >= 400) { res.destroy(); return ok({ status, location, text: '' }); }
      const how = { gzip: createGunzip, br: createBrotliDecompress, deflate: createInflate }[String(res.headers['content-encoding'] ?? '').toLowerCase()];
      const body = how ? res.pipe(how()) : res, chunks: Buffer[] = [];
      let size = 0;
      const end = () => { res.destroy(); ok({ status, location, text: Buffer.concat(chunks).subarray(0, LIMIT).toString('utf8') }); };
      body.on('data', (c: Buffer) => { chunks.push(c); size += c.length; if (size >= LIMIT) end(); });
      body.on('end', end); body.on('error', fail); res.on('error', fail);
    });
    req.on('error', (e) => fail(e instanceof Refused ? e : new Error('That site could not be reached')));
    req.end();
  });
}
/** Replaced in tests, which have no internet. */
export const net = { ask };
