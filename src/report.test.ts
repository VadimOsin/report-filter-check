import { before, after, test } from 'node:test';
import assert from 'node:assert/strict';
import { createApp } from './report';

let app: Awaited<ReturnType<typeof createApp>>;
let base: string;
before(async () => {
  app = await createApp();
  await app.listen(0, '127.0.0.1');
  base = await app.getUrl();
});
after(async () => { await app?.close(); });

const paths = ['/report', '/api/report', '/export'];
const cases: [string, string, string[], number][] = [
  ['2026-04-30','2026-04-30',['start','day','late'],15],
  ['2026-04-29','2026-04-29',['prior'],70],
  ['2026-05-01','2026-05-01',['next'],90],
  ['2026-04-29','2026-05-01',['prior','start','day','late','next'],175],
  ['2026-05-02','2026-05-02',[],0]
];
for (const [from,to,ids,total] of cases) {
  test(from + ' through ' + to, async () => {
    const query = new URLSearchParams({from,to}).toString();
    const page = await fetch(base + '/report?' + query);
    assert.equal(page.status,200);
    const html = await page.text();
    assert.deepEqual([...html.matchAll(/data-id="([^"]+)"/g)].map(m=>m[1]),ids);
    assert.ok(html.includes('<strong>' + total + '</strong>'));
    const links = [...html.matchAll(/href="([^"]+)"/g)].map(m=>m[1].replaceAll('&amp;', '&'));
    assert.deepEqual(links,paths.slice(1).map(p=>p+'?'+query));
    const [json,csv] = await Promise.all(links.map(path=>fetch(base+path)));
    assert.equal(json.status,200);
    assert.equal(csv.status,200);
    const api = await json.json() as { rows: {id:string}[]; total:number };
    assert.deepEqual(api.rows.map(r=>r.id),ids);
    assert.equal(api.total,total);
    const [header,...lines] = (await csv.text()).split('\r\n');
    assert.equal(header,'id,at,clicks');
    const rows = lines.map(line=>line.split(','));
    assert.deepEqual(rows.map(row=>row[0]),ids,'CSV row IDs');
    assert.equal(rows.reduce((sum,row)=>sum+Number(row[2]),0),total);
  });
}

for (const q of ['from=2026-02-30&to=2026-03-01','from=2026-04-30&to=2026-04-29',
  'from=2026-04-01','from=2026-04-30&from=2026-04-29&to=2026-05-01']) {
  test('reject ' + q,async () => {
    for(const path of paths) assert.equal((await fetch(base+path+'?'+q)).status,400,path);
  });
}
