import { mkdir, readFile, writeFile, copyFile } from 'node:fs/promises';
import { resolve } from 'node:path';

const out=resolve('site-dist');
await mkdir(out,{recursive:true});
const welcome=await readFile('public/welcome.html','utf8');
await writeFile(resolve(out,'index.html'),welcome
  .replaceAll('href="/styles.css"','href="./styles.css"')
  .replaceAll('href="/welcome"','href="./index.html"')
  .replaceAll('href="/"','href="./demo.html"')
  .replace('Local workspace demo','Product preview · Sample data'));
await copyFile('public/styles.css',resolve(out,'styles.css'));
await writeFile(resolve(out,'demo.html'),`<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>DuePilot | Sample dashboard</title><link rel="stylesheet" href="./styles.css"></head>
<body><div class="site"><header class="between"><a class="brand" href="./index.html"><span class="brandmark">◈</span><span>DuePilot<small>PRODUCT DEMO</small></span></a><a class="btn" href="./index.html">Back to product</a></header>
<main><div class="heading"><div><div class="eyebrow">Sample workspace</div><h1>Receivables overview</h1><p class="muted">Illustrative dashboard with fictional invoice data.</p></div></div>
<section class="hero"><div><div class="eyebrow">Payment operations</div><h2>Keep your cash flow moving</h2><p>Track balances and prioritize client follow-ups.</p></div></section>
<div class="metrics"><section class="card"><div class="metriclabel">Outstanding</div><div class="value">$13,450.00</div></section><section class="card"><div class="metriclabel">Overdue</div><div class="value danger">$8,800.00</div></section><section class="card"><div class="metriclabel">Received</div><div class="value positive">$2,100.00</div></section></div>
<section class="card"><h2>Invoice register</h2><div class="tablewrap"><table><thead><tr><th>Invoice</th><th>Client</th><th>Balance</th><th>Status</th></tr></thead><tbody>
<tr><td>INV-1048</td><td>Atlas Interiors</td><td>$4,200.00</td><td><span class="pill late">Overdue</span></td></tr>
<tr><td>INV-1049</td><td>Harbor Retail</td><td>$1,850.00</td><td><span class="pill late">Overdue</span></td></tr>
<tr><td>INV-1050</td><td>Greenline Foods</td><td>$2,750.00</td><td><span class="pill late">Overdue</span></td></tr>
<tr><td>INV-1051</td><td>Cedar &amp; Co.</td><td>$3,200.00</td><td><span class="pill">Open</span></td></tr>
<tr><td>INV-1052</td><td>Summit Works</td><td>$1,450.00</td><td><span class="pill">Open</span></td></tr>
</tbody></table></div></section></main></div></body></html>`);
console.log('Static product preview generated in site-dist/');
