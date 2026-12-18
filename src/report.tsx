import 'reflect-metadata';
import { BadRequestException, Controller, Get, Header, Module, Query } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { renderToStaticMarkup } from 'react-dom/server';

const events = [
  { id: 'prior', at: '2026-04-29T20:59:59.999Z', clicks: 70 },
  { id: 'start', at: '2026-04-29T21:00:00.000Z', clicks: 3 },
  { id: 'day',   at: '2026-04-30T09:00:00.000Z', clicks: 5 },
  { id: 'late',  at: '2026-04-30T20:59:59.999Z', clicks: 7 },
  { id: 'next',  at: '2026-04-30T21:00:00.000Z', clicks: 90 }
];

type Range = { from: string; to: string };
const DAY = 86_400_000;
const offset = 3 * 3_600_000;

function midnight(value: unknown) {
  if (typeof value !== 'string' || !/^2026-\d{2}-\d{2}$/.test(value)) {
    throw new BadRequestException('Expected a calendar date in 2026 (YYYY-MM-DD)');
  }
  const utc = Date.parse(value + 'T00:00:00Z');
  if (!Number.isFinite(utc) || new Date(utc).toISOString().slice(0, 10) !== value) {
    throw new BadRequestException('Invalid day');
  }
  return utc - offset;
}

function report({ from, to }: Range) {
  const start = midnight(from);
  const end = midnight(to) + DAY;
  if (start >= end) throw new BadRequestException('Reversed range');
  const rows = events.filter(({ at }) => start <= Date.parse(at) && Date.parse(at) < end);
  return { rows, total: rows.reduce((sum, r) => sum + r.clicks, 0) };
}

function Report({ range }: { range: Range }) {
  const { rows, total } = report(range);
  const query = new URLSearchParams(range).toString();
  return <html lang="ru"><head><meta charSet="utf-8"/><title>Сверка отчёта</title>
    <style>{'body{margin:6vh auto;max-width:780px;font:17px/1.6 system-ui;padding:1rem;color:#193b38}table{width:100%;border-collapse:collapse;margin:22px 0}td,th{text-align:left;border-bottom:1px solid #ceded9;padding:9px}input,button{padding:7px;margin:4px}button{background:#096554;border:0;color:white;padding:10px 20px}a{color:#096554}'}</style>
    </head><body><h1>Клики за период</h1>
    <p>Демонстрационные данные за 2026 год. Обе даты включены, время московское.</p>
    <form action="/report"><label>С <input type="date" required name="from" defaultValue={range.from}/></label>
      <label>По <input type="date" required name="to" defaultValue={range.to}/></label>
      <button>Показать</button></form>
    <table><thead><tr><th>ID</th><th>Событие (МСК)</th><th>Клики</th></tr></thead>
    <tbody>{rows.map(r => <tr key={r.id} data-id={r.id}><td>{r.id}</td>
      <td>{new Date(Date.parse(r.at) + offset).toISOString().slice(0,23).replace('T',' ')}</td>
      <td>{r.clicks}</td></tr>)}</tbody></table>
    <p>Итого <strong>{total}</strong></p>
    <a href={'/api/report?' + query}>JSON</a> · <a href={'/export?' + query}>Скачать CSV</a>
    </body></html>;
}

@Controller()
class ReportController {
  @Get('report')
  view(@Query('from') from: string, @Query('to') to: string) {
    return '<!doctype html>' + renderToStaticMarkup(<Report range={{ from, to }}/>);
  }

  @Get('api/report')
  json(@Query('from') from: string, @Query('to') to: string) {
    return report({ from, to });
  }

  @Get('export')
  @Header('Content-Type', 'text/csv; charset=utf-8')
  @Header('Content-Disposition', 'attachment; filename="report.csv"')
  csv(@Query('from') from: string, @Query('to') to: string) {
    const rows = events.filter(r => r.at.slice(0,10) >= from && r.at.slice(0,10) <= to);
    return ['id,at,clicks', ...rows.map(r => [r.id, r.at, r.clicks].join(','))].join('\r\n');
  }
}

@Module({ controllers: [ReportController] })
class ReportModule {}
export const createApp = () => NestFactory.create(ReportModule, { logger: false });
