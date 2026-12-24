import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFile } from 'node:fs/promises';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { randomUUID } from 'node:crypto';
import { openDatabase, currencies, today } from './db.ts';
import { stripeGateway, checkoutCurrencies, type StripeGateway, type StripeSession } from './stripe.ts';

const root = dirname(fileURLToPath(import.meta.url));
class InputError extends Error {}
const text = (v: unknown, label: string, max: number, optional = false) => {
  const s = typeof v === 'string' ? v.trim() : '';
  if ((!s && !optional) || s.length > max) throw new InputError('Invalid '+label);
  return s;
};
const date = (v: unknown) => {
  if (typeof v !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(v) || !Number.isFinite(Date.parse(v)) || new Date(v).toISOString().slice(0,10)!==v) throw new InputError('Invalid date');
  return v;
};
const amount = (v: unknown) => {
  const n = Number(v);
  if (!Number.isFinite(n) || n < .01 || n > 100000000 || Math.abs(n*100-Math.round(n*100))>.00001) throw new InputError('Enter a positive amount with at most two decimals');
  return Math.round(n*100);
};
async function body(req: IncomingMessage): Promise<Record<string,unknown>> {
  let raw = '';
  for await (const chunk of req) { raw += chunk; if (raw.length > 100000) throw new InputError('Request too large'); }
  try { const v = JSON.parse(raw); if (!v || typeof v!=='object' || Array.isArray(v)) throw Error(); return v; }
  catch { throw new InputError('Invalid request'); }
}
function json(res: ServerResponse, status: number, data: unknown) {
  res.writeHead(status, {'Content-Type':'application/json; charset=utf-8','Cache-Control':'no-store'});
  res.end(JSON.stringify(data));
}
export function createApp(dbPath?: string, stripe: StripeGateway = stripeGateway()) {
  const store = openDatabase(dbPath);
  const {db,workspace,insertInvoice,clear,transaction} = store;
  const creating=new Set<string>();
  const active=()=>!!db.prepare("SELECT id FROM checkouts WHERE status='open' LIMIT 1").get();
  function reconcile(id: string, session: StripeSession) {
    const row=db.prepare('SELECT id,amount,currency,status FROM checkouts WHERE id=?').get(session.id) as {id:string;amount:number;currency:string;status:string}|undefined;
    if (!row || row.status!=='open') return;
    if (session.payment_status==='paid') {
      if (session.amount_total!==row.amount || session.currency?.toUpperCase()!==row.currency) throw new InputError('Payment needs manual review');
      transaction(()=>{
        db.prepare('INSERT INTO payments VALUES (?,?,?,?)').run(randomUUID(),id,row.amount,today());
        db.prepare("UPDATE checkouts SET status='paid' WHERE id=?").run(row.id);
      });
    } else if (session.status==='expired') db.prepare("UPDATE checkouts SET status='expired' WHERE id=?").run(row.id);
  }
  const server = createServer(async (req,res) => {
    const path = new URL(req.url || '/', 'http://localhost').pathname;
    try {
      if (req.method==='GET' && path==='/api/workspace') return json(res,200,workspace());
      if (req.method==='GET' && path==='/api/capabilities') return json(res,200,{email:!!(process.env.RESEND_API_KEY && process.env.RESEND_FROM),stripe:stripe.configured});
      if (req.method==='GET' && path==='/api/export') {
        res.setHeader('Content-Disposition','attachment; filename="duepilot-backup.json"');
        return json(res,200,workspace());
      }
      if (req.method==='PUT' && path==='/api/settings') {
        const b=await body(req), business=text(b.business,'business name',100), currency=text(b.currency,'currency',3);
        if (!currencies.includes(currency)) throw new InputError('Unsupported currency');
        if ((active() || creating.size>0) && currency!==workspace().settings.currency) throw new InputError('Close open checkouts before changing currency');
        db.prepare('UPDATE settings SET business=?,currency=?,demo=0 WHERE id=1').run(business,currency);
        return json(res,200,workspace());
      }
      if (req.method==='POST' && path==='/api/clear') { if(active() || creating.size>0) throw new InputError('Close open checkouts first'); clear(); return json(res,200,workspace()); }
      const match=path.match(/^\/api\/invoices(?:\/([^/]+))?(?:\/(payments|followups|send|checkout|sync-checkout|expire-checkout))?$/);
      if (match) {
        const [,id,action]=match;
        const invoice=id ? workspace().invoices.find(i=>i.id===id) : undefined;
        if (id && !invoice) return json(res,404,{error:'Invoice not found'});
        if (id && creating.has(id)) throw new InputError('Checkout is being updated. Try again shortly.');
        if (invoice?.checkout?.status==='open' && ((req.method==='PUT' && !action) || req.method==='DELETE' || action==='payments')) throw new InputError('Close or sync the open checkout first');
        if ((req.method==='POST' && !id) || (req.method==='PUT' && id && !action)) {
          const b=await body(req);
          const number=text(b.number,'invoice number',50), client=text(b.client,'client name',120);
          const email=text(b.email,'email',254,true), description=text(b.description,'description',2000,true);
          const cents=amount(b.amount), issued=date(b.issued), due=date(b.due);
          if (due<issued) throw new InputError('Due date must follow issue date');
          if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new InputError('Enter a valid email');
          if (workspace().invoices.some(i=>i.id!==id && i.number.toLowerCase()===number.toLowerCase())) throw new InputError('Invoice number already exists');
          if (invoice && invoice.payments.reduce((s,p)=>s+Math.round(p.amount*100),0)>cents) throw new InputError('Total cannot be below payments received');
          if (id) db.prepare('UPDATE invoices SET number=?,client=?,email=?,description=?,amount=?,issued=?,due=? WHERE id=?').run(number,client,email,description,cents,issued,due,id);
          else insertInvoice({number,client,email,description,amount:cents/100,issued,due});
          db.prepare('UPDATE settings SET demo=0 WHERE id=1').run();
          return json(res,200,workspace());
        }
        if (req.method==='DELETE' && id && !action) {
          db.prepare('DELETE FROM invoices WHERE id=?').run(id); return json(res,200,workspace());
        }
        if (req.method==='POST' && id && action==='payments' && invoice) {
          const b=await body(req), cents=amount(b.amount), when=date(b.date);
          const remaining=Math.round(invoice.amount*100)-invoice.payments.reduce((s,p)=>s+Math.round(p.amount*100),0);
          if (cents>remaining || when>today() || when<invoice.issued) throw new InputError('Payment exceeds balance or has an invalid date');
          db.prepare('INSERT INTO payments VALUES (?,?,?,?)').run(randomUUID(),id,cents,when);
          return json(res,200,workspace());
        }
        if (req.method==='POST' && id && action==='followups') {
          const b=await body(req), note=text(b.note,'contact note',2000,true);
          db.prepare('INSERT INTO followups VALUES (?,?,?,?)').run(randomUUID(),id,today(),note);
          return json(res,200,workspace());
        }
        if (req.method==='POST' && id && invoice && ['checkout','sync-checkout','expire-checkout'].includes(action||'')) {
          if (!stripe.configured) throw new InputError('Stripe is not configured');
          if (creating.has(id)) throw new InputError('Checkout is being updated. Try again shortly.');
          creating.add(id);
          try {
            if (action==='checkout') {
              if (invoice.checkout?.status==='open') return json(res,200,workspace());
              const currency=workspace().settings.currency;
              if (!checkoutCurrencies.includes(currency)) throw new InputError('Stripe checkout supports USD, EUR, GBP, CAD and AUD in this version');
              const remaining=Math.round(invoice.amount*100)-invoice.payments.reduce((s,p)=>s+Math.round(p.amount*100),0);
              if (remaining<=0) throw new InputError('Invoice has no outstanding balance');
              const session=await stripe.create({invoiceId:id,number:invoice.number,amount:remaining,currency,email:invoice.email});
              if (!session.url) throw Error('Checkout URL unavailable');
              db.prepare('INSERT INTO checkouts VALUES (?,?,?,?,?,?)').run(session.id,id,session.url,'open',remaining,currency);
            } else {
              if (!invoice.checkout || invoice.checkout.status!=='open') throw new InputError('No open checkout');
              let session=await stripe.retrieve(invoice.checkout.id);
              if (action==='expire-checkout' && session.status==='open' && session.payment_status!=='paid') session=await stripe.expire(session.id);
              reconcile(id,session);
            }
            return json(res,200,workspace());
          } finally { creating.delete(id); }
        }
        if (req.method==='POST' && id && action==='send' && invoice) {
          if (!process.env.RESEND_API_KEY || !process.env.RESEND_FROM) throw new InputError('Email provider is not configured');
          if (!invoice.email) throw new InputError('Add a client email to the invoice first');
          const b=await body(req), message=text(b.message,'message',10000);
          const response=await fetch('https://api.resend.com/emails',{
            method:'POST',headers:{Authorization:'Bearer '+process.env.RESEND_API_KEY,'Content-Type':'application/json'},
            body:JSON.stringify({from:process.env.RESEND_FROM,to:[invoice.email],subject:'Payment reminder · '+invoice.number,text:message}),
            signal:AbortSignal.timeout(15000)
          });
          if (!response.ok) return json(res,502,{error:'Email provider did not accept the message. Check the provider dashboard before retrying.'});
          db.prepare('INSERT INTO followups VALUES (?,?,?,?)').run(randomUUID(),id,today(),'Email accepted by Resend');
          return json(res,200,workspace());
        }
      }
      const files: Record<string,[string,string]> = {
        '/':['index.html','text/html'], '/welcome':['welcome.html','text/html'], '/app.js':['app.js','text/javascript'], '/styles.css':['styles.css','text/css']
      };
      if (req.method==='GET' && files[path]) {
        const [file,type]=files[path]; const content=await readFile(resolve(root,'public',file));
        res.writeHead(200,{'Content-Type':type+'; charset=utf-8'}); return res.end(content);
      }
      return json(res,404,{error:'Not found'});
    } catch (e) {
      if (e instanceof InputError) return json(res,400,{error:e.message});
      console.error(e); return json(res,500,{error:'The workspace could not be updated'});
    }
  });
  return {server,store};
}
if (process.argv[1] && resolve(process.argv[1])===fileURLToPath(import.meta.url)) {
  const {server}=createApp();
  const port=Number(process.env.PORT || 3000);
  server.listen(port,'127.0.0.1',()=>console.log('DuePilot is running at http://localhost:'+port));
}
