import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server.ts';
import type { StripeGateway, StripeSession } from '../stripe.ts';

test('checkout links reconcile once and open checkouts can be closed', async () => {
  const sessions=new Map<string,StripeSession>();
  let count=0;
  const stripe:StripeGateway={
    configured:true,
    create:async i=>{
      const id='cs_test_'+(++count);
      const s={id,url:'https://checkout.stripe.com/example/'+id,status:'open',payment_status:'unpaid',amount_total:i.amount,currency:i.currency.toLowerCase()};
      sessions.set(id,s);return s;
    },
    retrieve:async id=>sessions.get(id)!,
    expire:async id=>{const s=sessions.get(id)!;s.status='expired';return s}
  };
  const {server,store}=createApp(':memory:',stripe);
  server.listen(0,'127.0.0.1');await once(server,'listening');
  const addr=server.address();assert.ok(addr&&typeof addr!=='string');
  const base='http://127.0.0.1:'+addr.port+'/api/';
  const call=async(path:string,method='GET',body?:unknown)=>{
    const r=await fetch(base+path,{method,headers:body?{'Content-Type':'application/json'}:undefined,body:body?JSON.stringify(body):undefined});
    return {status:r.status,data:await r.json() as any};
  };
  try {
    const ws=(await call('workspace')).data;
    const id=ws.invoices.find((i:any)=>i.number==='INV-1048').id;
    const created=await call('invoices/'+id+'/checkout','POST',{});
    const c=created.data.invoices.find((i:any)=>i.id===id).checkout;
    assert.equal(c.amount,4200);assert.equal(c.status,'open');
    await call('invoices/'+id+'/checkout','POST',{});assert.equal(count,1);
    assert.equal((await call('invoices/'+id+'/payments','POST',{amount:10,date:new Date().toISOString().slice(0,10)})).status,400);
    const s=sessions.get(c.id)!;s.status='complete';s.payment_status='paid';
    const synced=await call('invoices/'+id+'/sync-checkout','POST',{});
    const invoice=synced.data.invoices.find((i:any)=>i.id===id);
    assert.equal(invoice.checkout.status,'paid');assert.equal(invoice.payments.length,1);
    assert.equal((await call('invoices/'+id+'/sync-checkout','POST',{})).status,400);
    const other=ws.invoices.find((i:any)=>i.number==='INV-1049').id;
    await call('invoices/'+other+'/checkout','POST',{});
    const closed=await call('invoices/'+other+'/expire-checkout','POST',{});
    assert.equal(closed.data.invoices.find((i:any)=>i.id===other).checkout.status,'expired');
  } finally {server.close();await once(server,'close');store.db.close()}
});
