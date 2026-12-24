const $=id=>document.getElementById(id);
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
  Overview:'M3 3h8v8H3z M14 3h7v5h-7z M14 11h7v10h-7z M3 14h8v7H3z',
  Invoices:'M5 3h14v18l-3-2-4 2-4-2-3 2z M8 8h8 M8 12h8',
  'Follow-ups':'M4 5h16v12H9l-5 4z M8 9h8 M8 13h5',
  Settings:'M12 3l3 3 4 1 2 5-2 5-4 1-3 3-3-3-4-1-2-5 2-5 4-1z M9 12a3 3 0 1 0 6 0a3 3 0 1 0-6 0',
  wallet:'M3 6h17v14H3z M3 6l14-3v3 M15 11h6v5h-6z',
  clock:'M12 3a9 9 0 1 0 0 18a9 9 0 1 0 0-18 M12 7v5l4 2',
  calendar:'M4 6h16v15H4z M8 3v6 M16 3v6 M4 11h16',
  check:'M4 12l5 5L20 6',plus:'M12 4v16 M4 12h16'
};
const icon=n=>'<svg class="ico" viewBox="0 0 24 24" aria-hidden="true"><path d="'+paths[n]+'"/></svg>';
const viewerView=new URLSearchParams(location.search).get('view')==='viewer';
let state={settings:{business:'Workspace',currency:'USD',demo:false},invoices:[]},page='Overview',search='',filter='All',busy=false,emailEnabled=false,stripeEnabled=false;
const date=d=>[d.getFullYear(),String(d.getMonth()+1).padStart(2,'0'),String(d.getDate()).padStart(2,'0')].join('-');
const today=()=>date(new Date()), shift=n=>{let d=new Date();d.setDate(d.getDate()+n);return date(d)};
const lateDays=d=>Math.round((Date.parse(today())-Date.parse(d))/86400000);
const fmt=d=>new Date(d+'T12:00:00').toLocaleDateString('en-US',{month:'short',day:'numeric',year:'numeric'});
const round=n=>Math.round(n*100)/100;
const paid=i=>round(i.payments.reduce((s,p)=>s+p.amount,0));
const balance=i=>round(i.amount-paid(i));
const status=i=>balance(i)<=0?'Paid':lateDays(i.due)>0?'Overdue':lateDays(i.due)===0?'Due today':'Open';
const money=n=>new Intl.NumberFormat('en-US',{style:'currency',currency:state.settings.currency}).format(n);
const sum=arr=>round(arr.reduce((s,i)=>s+balance(i),0));
const get=id=>state.invoices.find(i=>i.id===id);
function toast(msg){$('toast').innerHTML='<div class="toast">'+esc(msg)+'</div>';clearTimeout(window.toastTimer);window.toastTimer=setTimeout(()=>$('toast').innerHTML='',3600)}
async function api(path,method='GET',data){
  const res=await fetch('/api/'+path,{method,headers:data?{'Content-Type':'application/json'}:undefined,body:data?JSON.stringify(data):undefined});
  const result=await res.json();if(!res.ok)throw Error(result.error||'Request failed');return result;
}
async function change(path,method,data){
  if(busy)return false;busy=true;
  try{state=await api(path,method,data);closeDialog();render();return true}catch(e){toast(e.message);return false}finally{busy=false}
}
function go(p){page=p;search='';filter='All';closeDialog();render()}
function button(label,action,id='',cls='btn'){return '<button class="'+cls+'" data-action="'+action+'" data-id="'+esc(id)+'">'+label+'</button>'}
function heading(title,sub){return '<div class="heading"><div><div class="eyebrow">Receivables workspace</div><h1>'+title+'</h1><div class="muted">'+sub+'</div></div>'+button(icon('plus')+' New invoice','new','','btn primary')+'</div>'}
function render(){
  $('adminLink').classList.toggle('selected',!viewerView);
  $('viewerLink').classList.toggle('selected',viewerView);
  if(viewerView){
    const viewerPages=['Overview','Invoices'];
    $('navigation').innerHTML=viewerPages.map(p=>'<button class="navbtn '+(p===page?'active':'')+'" data-action="navigate" data-id="'+p+'">'+icon(p)+p+'</button>').join('');
    $('crumb').textContent='Viewer / '+page;
    $('businessName').innerHTML=esc(state.settings.business)+'<small>Viewer preview</small>';
    document.querySelector('.avatar').textContent='VP';
    $('content').innerHTML=viewerDashboard();
    return;
  }
  $('navigation').innerHTML=Object.keys(paths).slice(0,4).map(p=>'<button class="navbtn '+(p===page?'active':'')+'" data-action="navigate" data-id="'+p+'">'+icon(p)+p+'</button>').join('');
  $('crumb').textContent=page;$('businessName').innerHTML=esc(state.settings.business)+'<small>Business workspace</small>';
  document.querySelector('.avatar').textContent=state.settings.business.split(/\s+/).slice(0,2).map(s=>s[0]||'').join('').toUpperCase();
  $('content').innerHTML=page==='Overview'?overview():page==='Invoices'?invoices():page==='Follow-ups'?followups():settings();
}
function viewerDashboard(){
  const all=state.invoices,open=all.filter(i=>balance(i)>0),late=open.filter(i=>status(i)==='Overdue');
  const metrics=[['Outstanding',sum(open),'wallet'],['Overdue',sum(late),'clock'],['Received',round(all.reduce((s,i)=>s+paid(i),0)),'check']];
  const rows=all.length?'<div class="tablewrap"><table><thead><tr><th>Invoice</th><th>Client</th><th>Due date</th><th>Balance</th><th>Status</th></tr></thead><tbody>'+all.map(i=>'<tr><td><b>'+esc(i.number)+'</b></td><td>'+esc(i.client)+'</td><td>'+fmt(i.due)+'</td><td>'+esc(money(balance(i)))+'</td><td><span class="pill '+(status(i)==='Overdue'?'late':status(i)==='Paid'?'paid':'')+'">'+status(i)+'</span></td></tr>').join('')+'</tbody></table></div>':'<div class="empty">No invoices yet.</div>';
  return '<div class="heading"><div><div class="eyebrow">Viewer preview</div><h1>'+(page==='Invoices'?'Invoice register':'Viewer dashboard')+'</h1><div class="muted">Read-only presentation of the workspace.</div></div></div>'+
    (page==='Overview'?'<section class="hero"><div><div class="eyebrow">Reporting</div><h2>Payment overview</h2><p>Review outstanding balances and recent invoice activity.</p></div></section><div class="metrics">'+metrics.map(([label,value,ic])=>'<section class="card metric"><div class="metriclabel">'+label+'<span class="metricicon">'+icon(ic)+'</span></div><div class="value">'+esc(money(value))+'</div></section>').join('')+'</div>':'')+
    '<section class="card"><h2>Invoice register</h2>'+rows+'</section>';
}
function overview(){
  const all=state.invoices,open=all.filter(i=>balance(i)>0),late=open.filter(i=>status(i)==='Overdue').sort((a,b)=>a.due.localeCompare(b.due));
  const buckets=[['Not overdue',open.filter(i=>lateDays(i.due)<=0),'#3577df'],['1–30 days',late.filter(i=>lateDays(i.due)<=30),'#e6a33c'],['31–60 days',late.filter(i=>lateDays(i.due)>30&&lateDays(i.due)<=60),'#e27e47'],['61+ days',late.filter(i=>lateDays(i.due)>60),'#c14c45']];
  const metrics=[['Outstanding',sum(open),open.length+' unpaid invoices','wallet',''],['Overdue',sum(late),late.length+' past-due invoices','clock','danger'],['Due in 7 days',sum(open.filter(i=>lateDays(i.due)<=0&&lateDays(i.due)>=-7)),'Including today','calendar',''],['Received',round(all.reduce((s,i)=>s+paid(i),0)),'All recorded payments','check','positive']];
  return heading('Receivables overview',new Date().toLocaleDateString('en-US',{weekday:'long',month:'long',day:'numeric',year:'numeric'}))+
  (state.settings.demo?'<div class="notice"><span>Sample workspace · Explore the workflow with demo invoices.</span>'+button('Start fresh','clear','','btn small')+'</div>':'')+
  '<section class="hero"><div><div class="eyebrow">Payment operations</div><h2>Keep your cash flow moving</h2><p>See what is due, prioritize follow-ups and record payments in one place.</p></div>'+button('Review follow-ups →','navigate','Follow-ups','btn')+'</section>'+
  '<div class="metrics">'+metrics.map(([label,value,desc,ic,cls])=>'<section class="card metric"><div class="metriclabel">'+label+'<span class="metricicon">'+icon(ic)+'</span></div><div class="value '+cls+'">'+esc(money(value))+'</div><div class="muted">'+desc+'</div></section>').join('')+'</div>'+
  '<div class="panels"><section class="card"><h2>Receivables aging</h2><div class="muted">Unpaid balance by time past due</div><div class="bars">'+buckets.map(([label,items,color])=>'<div><div class="barlabel"><span>'+label+'</span><b>'+esc(money(sum(items)))+'</b></div><div class="track"><div class="fill" style="width:'+(sum(open)?sum(items)/sum(open)*100:0)+'%;background:'+color+'"></div></div></div>').join('')+'</div></section>'+
  '<section class="card"><div class="between"><h2>Follow-up queue</h2>'+button('View all →','navigate','Follow-ups','linkbtn')+'</div><div class="muted">Oldest overdue invoices first</div><div class="queue">'+(late.slice(0,3).map(queueItem).join('')||'<div class="empty">No overdue invoices.</div>')+'</div></section></div>'+
  '<section class="card"><div class="between"><h2>Recent invoices</h2>'+button('All invoices →','navigate','Invoices','linkbtn')+'</div>'+table(all.slice(0,6))+'</section>';
}
function queueItem(i){return '<div class="qitem"><div><b>'+esc(i.client)+'</b><div class="muted">'+esc(i.number)+' · '+(lateDays(i.due)>0?lateDays(i.due)+' days late':'Due '+fmt(i.due))+'</div></div>'+button('Draft','draft',i.id,'btn small')+'</div>'}
function table(arr){
  if(!arr.length)return '<div class="empty">No invoices to display.</div>';
  return '<div class="tablewrap"><table><thead><tr><th>Invoice</th><th>Client</th><th>Due date</th><th>Balance</th><th>Status</th><th></th></tr></thead><tbody>'+arr.map(i=>{
    const s=status(i),cls=s==='Overdue'?'late':s==='Paid'?'paid':s==='Due today'?'due':'';
    return '<tr><td><b>'+esc(i.number)+'</b></td><td>'+esc(i.client)+'</td><td>'+fmt(i.due)+'</td><td>'+esc(money(balance(i)))+'</td><td><span class="pill '+cls+'">'+s+'</span></td><td>'+button('Details','details',i.id,'linkbtn')+'</td></tr>';
  }).join('')+'</tbody></table></div>';
}
function filtered(){return state.invoices.filter(i=>(filter==='All'||status(i)===filter)&&(i.client+' '+i.number).toLowerCase().includes(search.toLowerCase()))}
function invoices(){return heading('Invoices','Manage billing records and incoming payments.')+
  '<section class="card"><div class="between"><div class="tools"><input id="search" aria-label="Search invoices" placeholder="Search client or invoice" value="'+esc(search)+'"><select id="filter" aria-label="Filter status">'+['All','Open','Due today','Overdue','Paid'].map(s=>'<option '+(s===filter?'selected':'')+'>'+s+'</option>').join('')+'</select></div>'+button('Export CSV','csv','','btn')+'</div><div id="tableArea">'+table(filtered())+'</div></section>'}
function followups(){
  const arr=state.invoices.filter(i=>balance(i)>0&&lateDays(i.due)>=-3).sort((a,b)=>a.due.localeCompare(b.due));
  return heading('Follow-ups','Prepare reminders and track contact history.')+'<section class="card"><h2>Contact queue</h2><div class="muted">Overdue invoices and invoices due within three days.</div><div class="queue">'+(arr.map(i=>'<div class="qitem"><div><b>'+esc(i.client)+' · '+esc(i.number)+'</b><div class="muted">'+esc(money(balance(i)))+' · '+fmt(i.due)+' · '+i.followups.length+' contacts logged</div></div>'+button('Draft reminder','draft',i.id,'btn small')+'</div>').join('')||'<div class="empty">No contacts due.</div>')+'</div></section>';
}
function settings(){return heading('Workspace settings','Configure your business profile and data exports.')+
  '<section class="card"><h2>Business profile</h2><form id="settingsForm" class="stack"><label>Business name<input name="business" required maxlength="100" value="'+esc(state.settings.business)+'"></label><label>Currency<select name="currency">'+['USD','GBP','EUR','PKR','INR','AED','SAR','CAD','AUD'].map(c=>'<option '+(c===state.settings.currency?'selected':'')+'>'+c+'</option>').join('')+'</select></label><div class="muted">Currency changes the display unit. Existing amounts are not converted.</div><div><button class="btn primary">Save settings</button></div></form></section>'+
  '<section class="card sectiongap"><h2>Workspace data</h2><p class="muted">Download your records or clear this local workspace.</p><div class="tools sectiongap"><a class="btn" href="/api/export" download>Download JSON</a>'+button('Clear workspace','clear','','btn dangerbtn')+'</div></section>';
}
function dialog(title,body){$('dialog').innerHTML='<div class="overlay"><section class="dialog" role="dialog" aria-modal="true" aria-label="'+esc(title)+'"><div class="between"><h2>'+esc(title)+'</h2>'+button('✕','close','','btn small')+'</div>'+body+'</section></div>';let el=$('dialog').querySelector('input,textarea,button');el?.focus()}
function closeDialog(){$('dialog').innerHTML=''}
function edit(id=''){
  const i=get(id),nums=new Set(state.invoices.map(x=>x.number.toLowerCase()));let n=1;while(nums.has('inv-'+String(n).padStart(4,'0')))n++;
  const input=(label,name,value,type='text',extra='')=>'<label>'+label+'<input name="'+name+'" type="'+type+'" value="'+esc(value)+'" '+extra+'></label>';
  dialog(i?'Edit invoice':'New invoice','<form id="invoiceForm" data-id="'+esc(id)+'"><div class="formgrid">'+
    input('Invoice number','number',i?.number||'INV-'+String(n).padStart(4,'0'),'text','required maxlength="50"')+
    input('Client name','client',i?.client||'','text','required maxlength="120"')+
    '<div class="full">'+input('Client email (optional)','email',i?.email||'','email','maxlength="254"')+'</div>'+
    input('Amount ('+state.settings.currency+')','amount',i?.amount||'','number','min=".01" step=".01" required')+
    input('Due date','due',i?.due||shift(14),'date','required')+
    input('Issue date','issued',i?.issued||today(),'date','required')+
    '<label class="full">Description<textarea name="description" rows="3" maxlength="2000">'+esc(i?.description||'')+'</textarea></label></div><div class="actions">'+button('Cancel','close','','btn')+'<button class="btn primary">Save invoice</button></div></form>');
}
function details(id){const i=get(id);if(!i)return;
  dialog(i.number,'<div class="stack"><div><h3>'+esc(i.client)+'</h3><div class="muted">'+esc(i.email||'No email recorded')+'</div></div><p>'+esc(i.description)+'</p>'+
  '<div class="detailrow"><span>Invoice total</span><b>'+esc(money(i.amount))+'</b></div><div class="detailrow"><span>Received</span><b>'+esc(money(paid(i)))+'</b></div><div class="detailrow"><span>Balance</span><b>'+esc(money(balance(i)))+'</b></div>'+
  '<div class="muted">Issued '+fmt(i.issued)+' · Due '+fmt(i.due)+'</div>'+
  i.payments.map(p=>'<div class="muted">Payment '+esc(money(p.amount))+' · '+fmt(p.date)+'</div>').join('')+
  i.followups.map(f=>'<div class="muted">Contacted '+fmt(f.date)+' '+esc(f.note)+'</div>').join('')+
  (i.checkout?'<div class="notice">Stripe checkout · '+esc(i.checkout.status)+' · '+esc(money(i.checkout.amount))+'</div>':'')+
  (i.checkout?.status==='open'?'<div class="tools">'+button('Copy checkout link','copy-checkout',id)+button('Sync payment','sync-checkout',id,'btn primary')+button('Close checkout','expire-checkout',id)+'</div>':'')+
  '<div class="tools">'+(balance(i)>0?((i.checkout?.status!=='open'?button('Record payment','payment',id,'btn primary'):'')+button('Draft reminder','draft',id)+(stripeEnabled&&i.checkout?.status!=='open'?button('Create Stripe checkout','checkout',id):'')):'')+
  (i.checkout?.status!=='open'?button('Edit','edit',id)+button('Delete','delete',id,'btn dangerbtn'):'')+button('Print','print',id)+'</div></div>');
}
function payment(id){const i=get(id);dialog('Record payment','<form id="paymentForm" data-id="'+id+'" class="stack"><label>Amount ('+state.settings.currency+')<input name="amount" type="number" min=".01" step=".01" max="'+balance(i)+'" value="'+balance(i)+'" required></label><label>Payment date<input name="date" type="date" min="'+i.issued+'" max="'+today()+'" value="'+today()+'" required></label><button class="btn primary">Save payment</button></form>')}
function draft(id){const i=get(id),msg='Hello '+i.client+',\n\nA friendly reminder regarding invoice '+i.number+'. The outstanding balance is '+money(balance(i))+', due '+fmt(i.due)+'. Please let us know if you need a copy or have already arranged payment.'+(i.checkout?.status==='open'?'\n\nPay online: '+i.checkout.url:'')+'\n\nThank you,\n'+state.settings.business;
  dialog('Reminder draft','<div class="stack"><p class="muted">'+(emailEnabled&&i.email?'Review before sending to '+esc(i.email)+'.':'Review this message and send it using your email or messaging app.')+'</p><textarea id="draftText" rows="10">'+esc(msg)+'</textarea><div class="tools">'+(emailEnabled&&i.email?button('Send email','send',id,'btn primary'):'')+button('Copy message','copy','','btn')+button('Mark contacted','contact',id)+'</div></div>')}
function confirmAction(action,id=''){let clear=action==='clear';
  dialog(clear?'Clear workspace?':'Delete invoice?','<p class="sectiongap">'+(clear?'All invoices and payment history will be removed. Download a copy first if needed.':'This removes the invoice and its payment history.')+'</p><div class="actions">'+(clear?'<a class="btn" href="/api/export" download>Download data</a>':'')+button('Cancel','close')+button('Confirm',clear?'confirm-clear':'confirm-delete',id,'btn primary')+'</div>')}
function printInvoice(id){const i=get(id);let area=$('printArea');if(!area){area=document.createElement('section');area.id='printArea';document.body.append(area)}area.innerHTML='<h1>'+esc(state.settings.business)+'</h1><h2>Invoice '+esc(i.number)+'</h2><p>Bill to '+esc(i.client)+'</p><p>Issued '+fmt(i.issued)+' · Due '+fmt(i.due)+'</p><hr><p>'+esc(i.description)+'</p><p>Total '+esc(money(i.amount))+'<br>Received '+esc(money(paid(i)))+'<br>Balance '+esc(money(balance(i)))+'</p>';window.print()}
function csv(){
  const cell=v=>'"'+String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replace(/"/g,'""')+'"';
  const rows=[['Invoice','Client','Email','Issued','Due','Currency','Amount','Received','Balance','Status'],...state.invoices.map(i=>[i.number,i.client,i.email,i.issued,i.due,state.settings.currency,i.amount,paid(i),balance(i),status(i)])];
  const url=URL.createObjectURL(new Blob([rows.map(r=>r.map(cell).join(',')).join('\r\n')],{type:'text/csv'}));const a=document.createElement('a');a.href=url;a.download='duepilot-invoices.csv';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
}
document.addEventListener('click',async e=>{
  const b=e.target.closest('[data-action]');if(!b)return;e.preventDefault();const a=b.dataset.action,id=b.dataset.id;
  if(a==='navigate')go(id);if(a==='new')edit();if(a==='edit')edit(id);if(a==='close')closeDialog();if(a==='details')details(id);
  if(a==='payment')payment(id);if(a==='draft')draft(id);if(a==='clear'||a==='delete')confirmAction(a,id);
  if(a==='confirm-clear'&&await change('clear','POST',{}))toast('Workspace cleared');
  if(a==='confirm-delete'&&await change('invoices/'+id,'DELETE'))toast('Invoice deleted');
  if(a==='contact'&&await change('invoices/'+id+'/followups','POST',{}))toast('Contact logged');
  if(['checkout','sync-checkout','expire-checkout'].includes(a)){
    if(a==='expire-checkout'&&!window.confirm('Close this Stripe checkout link?'))return;
    if(await change('invoices/'+id+'/'+a,'POST',{})){details(id);toast(a==='checkout'?'Checkout link created':'Checkout updated')}
  }
  if(a==='copy-checkout'){
    const url=get(id)?.checkout?.url;if(!url)return;
    try{await navigator.clipboard.writeText(url);toast('Checkout link copied')}catch{window.prompt('Copy checkout link',url)}
  }
  if(a==='send'){
    const message=$('draftText').value;
    if(window.confirm('Send this reminder to '+get(id).email+'?') && await change('invoices/'+id+'/send','POST',{message}))toast('Email accepted by provider');
  }
  if(a==='print')printInvoice(id);if(a==='csv')csv();
  if(a==='copy'){try{await navigator.clipboard.writeText($('draftText').value);toast('Message copied')}catch{$('draftText').select();toast('Text selected. Copy it manually.')}} 
});
document.addEventListener('input',e=>{if(e.target.id==='search'){search=e.target.value;$('tableArea').innerHTML=table(filtered())}});
document.addEventListener('change',e=>{if(e.target.id==='filter'){filter=e.target.value;$('tableArea').innerHTML=table(filtered())}});
document.addEventListener('submit',async e=>{
  const f=e.target;if(!['invoiceForm','paymentForm','settingsForm'].includes(f.id))return;e.preventDefault();
  const data=Object.fromEntries(new FormData(f)),id=f.dataset.id;
  if(f.id==='invoiceForm'){if(await change(id?'invoices/'+id:'invoices',id?'PUT':'POST',data))toast('Invoice saved')}
  if(f.id==='paymentForm'){if(await change('invoices/'+id+'/payments','POST',data)){details(id);toast('Payment recorded')}}
  if(f.id==='settingsForm'){if(await change('settings','PUT',data))toast('Settings saved')}
});
document.addEventListener('keydown',e=>{if(e.key==='Escape')closeDialog()});
api('workspace').then(s=>{state=s;render()}).catch(e=>{$('content').innerHTML='<div class="notice">Could not load the workspace. Refresh to retry.</div>';toast(e.message)});
api('capabilities').then(c=>{emailEnabled=c.email;stripeEnabled=c.stripe}).catch(()=>{});
if(new URLSearchParams(location.search).has('checkout'))toast('Return from checkout. Open the invoice and select Sync payment to update its status.');
