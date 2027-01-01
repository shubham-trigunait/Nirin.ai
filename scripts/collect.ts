import { collect } from '../lib/run';
collect().then((s) => { console.log(s); process.exit(0); }, (e) => { console.error(e); process.exit(1); });
