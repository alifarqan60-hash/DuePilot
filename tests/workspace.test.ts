import test from 'node:test';
import assert from 'node:assert/strict';
import { once } from 'node:events';
import { createApp } from '../server.ts';
import { today, shift } from '../db.ts';

test('invoice and payment workflow persists in SQLite', async () => {
  const {server,store}=createApp(':memory:');
  server.listen(0,'127.0.0.1'); await once(server,'listening');
  const address=server.address(); assert.ok(address && typeof address!=='string');
  const base='http://127.0.0.1:'+address.port;
  const call=async(path:string,method='GET',data?:unknown)=>{
    const r=await fetch(base+'/api/'+path,{method,headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});
    return {status:r.status,data:await r.json() as any};
  };
  try {
    assert.equal((await call('workspace')).data.invoices.length,6);
    const created=await call('invoices','POST',{number:'TEST-1',client:'Example client',email:'',description:'Design',amount:100,issued:today(),due:shift(10)});
    assert.equal(created.status,200);
    const id=created.data.invoices.find((i:any)=>i.number==='TEST-1').id;
    const partial=await call('invoices/'+id+'/payments','POST',{amount:40,date:today()});
    assert.equal(partial.data.invoices.find((i:any)=>i.id===id).payments[0].amount,40);
    assert.equal((await call('invoices/'+id+'/payments','POST',{amount:61,date:today()})).status,400);
    const contact=await call('invoices/'+id+'/followups','POST',{note:'Called'});
    assert.equal(contact.data.invoices.find((i:any)=>i.id===id).followups[0].note,'Called');
    assert.equal((await call('invoices/'+id+'/payments','POST',{amount:60,date:today()})).status,200);
    assert.equal((await call('settings','PUT',{business:'Example Studio',currency:'PKR'})).data.settings.currency,'PKR');
    assert.equal((await call('invoices/'+id,'DELETE')).data.invoices.length,6);
    assert.equal((await fetch(base+'/')).status,200);
    assert.equal((await fetch(base+'/welcome')).status,200);
  } finally { server.close(); await once(server,'close'); store.db.close(); }
});
