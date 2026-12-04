export const sources = ['store','supplier'];
export const labels = {store:'Storefront',supplier:'Supplier'};
export const hour = 3600000;
const columns = ['sku','name','quantity','reorder_point','observed_at'];

export function parseCSV(text, now = Date.now()) {
  const clean = text.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  const rows = [];
  let row = [], field = '', quoted = false, closed = false;
  function endField() {
    row.push(field);
    field = '';
    closed = false;
  }
  for (let i=0; i<clean.length; i++) {
    const char = clean[i];
    if (quoted) {
      if (char === '"' && clean[i+1] === '"') {field += '"'; i++;}
      else if (char === '"') {quoted = false; closed = true;}
      else field += char;
    } else if (char === ',' || char === '\n') {
      endField();
      if (char === '\n') {rows.push(row); row = [];}
    } else if (char === '"' && !field && !closed) quoted = true;
    else if (char === '"' || closed) throw new Error('Invalid quoting in CSV.');
    else field += char;
  }
  if (quoted) throw new Error('An opening quote is missing its closing quote.');
  endField();
  rows.push(row);
  const populated = rows.filter(fields => fields.some(value => value.trim()));
  const header = populated.shift()?.map(value => value.trim()) ?? [];
  if (header.length !== columns.length || columns.some((value,i) => header[i] !== value)) {
    throw new Error('Expected the five columns shown in the import dialog.');
  }
  if (!populated.length) throw new Error('CSV must contain at least one product.');
  const used = new Set();
  return populated.map((fields,index) => {
    const [sku,name,quantity,reorder,observed] = fields.map(value => value.trim());
    const time = Date.parse(observed);
    if (fields.length !== 5 || !sku || sku.length > 100 || !name || name.length > 200 ||
        !/^-?\d{1,9}$/.test(quantity) || !/^\d{1,9}$/.test(reorder) ||
        !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(observed) ||
        !Number.isFinite(time) || time > now + 5*60000) {
      throw new Error('Invalid SKU, name, whole-number counts, or ISO timestamp in record ' + (index+2) + '.');
    }
    const key = sku.toUpperCase();
    if (used.has(key)) throw new Error('Duplicate SKU: ' + key);
    used.add(key);
    return {sku:key,name,quantity:Number(quantity),reorder:Number(reorder),observed:time};
  });
}

export function importSnapshot(state,source,records,at=Date.now()) {
  if (!sources.includes(source)) throw new Error('Unknown source.');
  const previous = new Map(state.current[source].map(record => [record.sku,record]));
  for (const record of records) {
    const old = previous.get(record.sku);
    if (old && (record.observed < old.observed || (record.observed === old.observed &&
        (record.quantity !== old.quantity || record.reorder !== old.reorder || record.name !== old.name)))) {
      throw new Error(record.sku + ' is older than or conflicts with the current source record.');
    }
  }
  return {
    current:{...state.current,[source]:records},
    history:{...state.history,[source]:[...state.history[source],{at,records}].slice(-30)}
  };
}

export function reconcile(state,now=Date.now()) {
  const index = new Map();
  for (const source of sources) {
    for (const record of state.current[source]) {
      if (!index.has(record.sku)) index.set(record.sku,{sku:record.sku});
      index.get(record.sku)[source] = record;
    }
  }
  return [...index.values()].map(item => {
    const {store,supplier} = item;
    const delta = store && supplier ? store.quantity - supplier.quantity : null;
    const stale = [store,supplier].some(record => record && now-record.observed > 24*hour);
    const low = [store,supplier].some(record => record && record.quantity <= record.reorder);
    return {...item,name:(store ?? supplier).name,delta,stale,low,mismatch:delta !== 0};
  }).sort((a,b) => Number(b.mismatch)-Number(a.mismatch) || a.sku.localeCompare(b.sku));
}

export function demo(now=Date.now()) {
  const products = [
    ['AC-104','Arc Table Lamp',12,4,5],['BA-205','Basin Ceramic Set',28,28,6],
    ['CO-310','Contour Side Chair',3,2,5],['DR-490','Drift Linen Throw',18,15,5],
    ['FO-125','Forma Pendant',16,16,6],['GR-570','Grid Utility Shelf',0,8,3],
    ['HE-700','Hearth Planter',31,31,8],['NO-320','Nook Desk Tray',9,9,3],
    ['ST-155','Still Glass Carafe',20,20,7],['TR-650','Trace Floor Lamp',5,5,5]
  ];
  let state={current:{store:[],supplier:[]},history:{store:[],supplier:[]}};
  for (let day=6; day>=0; day--) {
    for (const [sourceIndex,source] of sources.entries()) {
      const observed=now-(day*24+sourceIndex+1)*hour;
      const records=products.filter(row=>source==='store'||row[0]!=='DR-490')
        .map(([sku,name,store,supplier,reorder],i)=>({sku,name,reorder,observed:observed-(i===7?30*hour:0),
          quantity:(source==='store'?store:supplier)+day*((i%3)+1)}));
      state=importSnapshot(state,source,records,observed);
    }
  }
  return state;
}

