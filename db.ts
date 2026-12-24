import { DatabaseSync } from 'node:sqlite';
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { randomUUID } from 'node:crypto';

export type Checkout = { id: string; url: string; status: string; amount: number; currency: string };
export type Invoice = { id: string; number: string; client: string; email: string; description: string; amount: number; issued: string; due: string; payments: { id: string; amount: number; date: string }[]; followups: { id: string; date: string; note: string }[]; checkout?: Checkout };
export type Settings = { business: string; currency: string; demo: boolean };
export const today = () => { const d = new Date(); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'); };
export const shift = (n: number) => { const d = new Date(); d.setDate(d.getDate()+n); return [d.getFullYear(), String(d.getMonth()+1).padStart(2,'0'), String(d.getDate()).padStart(2,'0')].join('-'); };
export const currencies = ['USD','GBP','EUR','PKR','INR','AED','SAR','CAD','AUD'];
export function openDatabase(path = process.env.DUEPILOT_DB || resolve('data/duepilot.sqlite')) {
  if (path !== ':memory:') mkdirSync(dirname(path), { recursive: true });
  const db = new DatabaseSync(path);
  db.exec(`
    PRAGMA foreign_keys = ON;
    CREATE TABLE IF NOT EXISTS settings (id INTEGER PRIMARY KEY, business TEXT NOT NULL, currency TEXT NOT NULL, demo INTEGER NOT NULL);
    CREATE TABLE IF NOT EXISTS invoices (id TEXT PRIMARY KEY, number TEXT NOT NULL UNIQUE COLLATE NOCASE, client TEXT NOT NULL, email TEXT NOT NULL, description TEXT NOT NULL, amount INTEGER NOT NULL, issued TEXT NOT NULL, due TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS payments (id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE, amount INTEGER NOT NULL, date TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS followups (id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE, date TEXT NOT NULL, note TEXT NOT NULL);
    CREATE TABLE IF NOT EXISTS checkouts (id TEXT PRIMARY KEY, invoice_id TEXT NOT NULL REFERENCES invoices(id) ON DELETE CASCADE, url TEXT NOT NULL, status TEXT NOT NULL, amount INTEGER NOT NULL, currency TEXT NOT NULL);
  `);
  const transaction = (fn: () => void) => { db.exec('BEGIN'); try { fn(); db.exec('COMMIT'); } catch (e) { db.exec('ROLLBACK'); throw e; } };
  function insertInvoice(i: Omit<Invoice,'payments'|'followups'|'checkout'|'id'>, id = randomUUID()) {
    db.prepare('INSERT INTO invoices VALUES (?,?,?,?,?,?,?,?)').run(id,i.number,i.client,i.email,i.description,Math.round(i.amount*100),i.issued,i.due);
    return id;
  }
  function seed() {
    transaction(() => {
      db.prepare('INSERT OR REPLACE INTO settings VALUES (1,?,?,1)').run('Northstar Studio','USD');
      const rows: [string,string,number,number][] = [
        ['INV-1048','Atlas Interiors',4200,-24],['INV-1049','Harbor Retail',1850,-12],
        ['INV-1050','Greenline Foods',2750,-5],['INV-1051','Cedar & Co.',3200,5],
        ['INV-1052','Summit Works',1450,15],['INV-1053','Bright Supply',2100,-9]
      ];
      rows.forEach(([number,client,amount,due], index) => {
        const id = insertInvoice({number,client,amount,issued:shift(-40),due:shift(due),email:'',description:'Professional services'});
        if (index===5) db.prepare('INSERT INTO payments VALUES (?,?,?,?)').run(randomUUID(),id,210000,shift(-8));
      });
    });
  }
  if (!db.prepare('SELECT id FROM settings WHERE id=1').get()) seed();
  function workspace() {
    const s = db.prepare('SELECT business,currency,demo FROM settings WHERE id=1').get() as {business:string;currency:string;demo:number};
    const rows = db.prepare('SELECT * FROM invoices ORDER BY issued DESC, number DESC').all() as unknown as Omit<Invoice,'payments'|'followups'|'checkout'>[];
    const invoices: Invoice[] = rows.map(i => ({
      ...i, amount: i.amount/100,
      payments: (db.prepare('SELECT id,amount,date FROM payments WHERE invoice_id=? ORDER BY date').all(i.id) as unknown as Invoice['payments']).map(p=>({...p,amount:p.amount/100})),
      followups: db.prepare('SELECT id,date,note FROM followups WHERE invoice_id=? ORDER BY date').all(i.id) as unknown as Invoice['followups'],
      checkout: (() => {
        const c=db.prepare('SELECT id,url,status,amount,currency FROM checkouts WHERE invoice_id=? ORDER BY rowid DESC LIMIT 1').get(i.id) as unknown as Checkout | undefined;
        return c ? {...c,amount:c.amount/100} : undefined;
      })()
    }));
    return { settings: {business:s.business,currency:s.currency,demo:!!s.demo}, invoices };
  }
  function clear() {
    transaction(() => {
      db.exec('DELETE FROM invoices');
      db.prepare('UPDATE settings SET business=?, demo=0 WHERE id=1').run('My business');
    });
  }
  return { db, workspace, insertInvoice, transaction, clear };
}
