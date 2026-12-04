import {sources,labels,parseCSV,importSnapshot,reconcile,demo} from './core.mjs';
const get=id=>document.getElementById(id);
const key='stockwatch-inventory-v1';
let state=demo(), selected='AC-104';
try { state=JSON.parse(localStorage.getItem(key)) ?? state; } catch {}
const fmt=new Intl.DateTimeFormat(undefined,{dateStyle:'medium',timeStyle:'short'});
const qty=record=>record?.quantity ?? '—';
const signed=delta=>delta===null?'—':delta>0?'+'+delta:String(delta);
function node(tag,text,className) {
  const element=document.createElement(tag);
  if(text!==undefined) element.textContent=text;
  if(className) element.className=className;
  return element;
}

function render() {
  const all=reconcile(state);
  get('tracked').textContent=all.length;
  for(const filter of ['mismatch','low','stale']) get(filter).textContent=all.filter(item=>item[filter]).length;
  get('sync').textContent=sources.map(source=>labels[source]+': '+(state.history[source].length?fmt.format(state.history[source].at(-1).at):'No import')).join(' · ');
  const filter=get('filter').value;
  const query=get('search').value.toLowerCase().trim();
  const visible=all.filter(item=>(filter==='all'||item[filter])&&(item.name+' '+item.sku).toLowerCase().includes(query));
  selected=visible.find(item=>item.sku===selected)?.sku ?? visible[0]?.sku;
  get('rows').replaceChildren(...visible.map(item=>{
    const row=node('tr');
    if(item.sku===selected) row.className='selected';
    const name=node('button',undefined,'product');
    name.setAttribute('aria-current',String(item.sku===selected));
    name.append(node('strong',item.name),node('small',item.sku));
    name.onclick=()=>{selected=item.sku;render();[...document.querySelectorAll('.product')].find(button=>button.getAttribute('aria-current')==='true')?.focus();};
    const cell=node('td');
    cell.append(name);
    const flag=!item.store||!item.supplier?'Missing source':item.mismatch?'Discrepancy':item.low?'Low stock':item.stale?'Stale':'In sync';
    const badge=node('td');
    badge.append(node('span',flag,'pill'+(item.mismatch||item.low?' warn':item.stale?' muted':'')));
    row.append(cell,node('td',qty(item.store)),node('td',qty(item.supplier)),node('td',signed(item.delta)),badge);
    return row;
  }));
  if(!visible.length) {
    const empty=node('td','No matching products.');
    empty.colSpan=5;
    get('rows').append(node('tr'));
    get('rows').lastChild.append(empty);
  }
  detail(visible.find(item=>item.sku===selected));
}

function detail(item) {
  const panel=get('detail');
  panel.replaceChildren();
  if(!item) {panel.append(node('p','Select a product to see its source data.'));return;}
  panel.append(node('h2',item.name),node('p',item.sku+' · Store minus supplier: '+signed(item.delta)));
  const grid=node('div',undefined,'kv');
  for(const source of sources) {
    const record=item[source];
    const card=node('article');
    card.append(node('small',labels[source]),node('strong',qty(record)),
      node('small',record?fmt.format(record.observed):'Missing from latest snapshot'),
      node('small',record?'Reorder at '+record.reorder:''));
    grid.append(card);
  }
  const canvas=node('canvas',undefined,'chart');
  canvas.width=480;
  canvas.height=205;
  canvas.setAttribute('role','img');
  const series=sources.map(source=>state.history[source].map(snapshot=>({at:snapshot.at,
    quantity:snapshot.records.find(record=>record.sku===item.sku)?.quantity ?? null})));
  canvas.setAttribute('aria-label',series.map((points,i)=>labels[sources[i]]+' quantities: '+points.map(p=>p.quantity??'missing').join(', ')).join('. '));
  const legend=node('div',undefined,'legend');
  legend.append(...sources.map(source=>node('span',labels[source])));
  const history=node('ul');
  const events=sources.flatMap(source=>state.history[source].map(snapshot=>({source,...snapshot})))
    .sort((a,b)=>b.at-a.at).slice(0,6);
  for(const event of events) history.append(node('li',fmt.format(event.at)+' · '+labels[event.source]+' · '+qty(event.records.find(record=>record.sku===item.sku))));
  panel.append(grid,node('h3','Stock history'),canvas,legend,node('h3','Recent imports'),history);
  chart(canvas,series);
}

function chart(canvas,series) {
  const ctx=canvas.getContext('2d');
  const points=series.flat();
  const min=Math.min(...points.map(point=>point.at));
  const max=Math.max(...points.map(point=>point.at));
  const peak=Math.max(4,...points.map(point=>point.quantity??0));
  const step=Math.ceil(peak/4);
  const top=step*4;
  const x=at=>42+426*(max===min?.5:(at-min)/(max-min));
  const y=quantity=>175-153*quantity/top;
  ctx.font='12px system-ui';
  for(let i=0;i<=4;i++) {
    const value=i*step;
    ctx.strokeStyle='#dce4f1';
    ctx.beginPath();ctx.moveTo(42,y(value));ctx.lineTo(468,y(value));ctx.stroke();
    ctx.fillStyle='#52617a';ctx.fillText(String(value),5,y(value)+4);
  }
  series.forEach((list,index)=>{
    const color=['#356bd1','#128565'][index];
    ctx.strokeStyle=color;ctx.fillStyle=color;ctx.lineWidth=2.5;
    ctx.beginPath();
    let connected=false;
    for(const point of list) {
      if(point.quantity===null) {connected=false;continue;}
      if(connected) ctx.lineTo(x(point.at),y(point.quantity));
      else ctx.moveTo(x(point.at),y(point.quantity));
      connected=true;
    }
    ctx.stroke();
    for(const point of list) {
      if(point.quantity===null) continue;
      ctx.beginPath();ctx.arc(x(point.at),y(point.quantity),3,0,Math.PI*2);ctx.fill();
    }
  });
  const date=new Intl.DateTimeFormat(undefined,{month:'short',day:'numeric'});
  ctx.fillStyle='#52617a';
  ctx.fillText(date.format(min),42,196);
  if(max!==min) {const end=date.format(max);ctx.fillText(end,468-ctx.measureText(end).width,196);}
}

get('search').oninput=render;
get('filter').onchange=render;
get('open').onclick=()=>{get('error').textContent='';get('dialog').showModal();};
get('cancel').onclick=()=>get('dialog').close();
get('import').onsubmit=async event=>{
  event.preventDefault();
  const form=event.currentTarget;
  const data=new FormData(form);
  const source=data.get('source');
  const file=data.get('file');
  const submit=form.querySelector('button.primary');
  submit.disabled=true;
  get('error').textContent='';
  try {
    if(file.size>250000) throw new Error('Choose a CSV smaller than 250 KB.');
    const records=parseCSV(await file.text());
    const next=importSnapshot(state,source,records);
    try {localStorage.setItem(key,JSON.stringify(next));}
    catch {throw new Error('Browser storage is full or unavailable. The import was not applied.');}
    state=next;
    get('dialog').close();
    form.reset();
    get('notice').textContent='Imported '+records.length+' products from '+labels[source]+'.';
    render();
  } catch(error) {get('error').textContent=error.message;}
  finally {submit.disabled=false;}
};
get('example').onclick=()=>{
  const text='sku,name,quantity,reorder_point,observed_at\nAC-104,Arc Table Lamp,11,5,'+new Date().toISOString()+'\nBA-205,Basin Ceramic Set,28,6,'+new Date().toISOString()+'\n';
  const url=URL.createObjectURL(new Blob([text],{type:'text/csv'}));
  const link=node('a');
  link.href=url;link.download='stockwatch-sample.csv';link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
};
render();
