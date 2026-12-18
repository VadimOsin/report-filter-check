import { createApp } from './report';
async function main() {
  const app = await createApp();
  await app.listen(3000, '127.0.0.1');
  console.log('http://127.0.0.1:3000/report?from=2026-04-30&to=2026-04-30');
}
void main();
