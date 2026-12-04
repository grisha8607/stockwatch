import {parseCSV} from './core.mjs';
const query = `
query InventorySnapshot($location: ID!, $cursor: String) {
  location(id: $location) {
    inventoryLevels(first: 50, after: $cursor) {
      nodes {
        item { sku }
        quantities(names: ["available"]) { name quantity }
      }
      pageInfo { hasNextPage endCursor }
    }
  }
}`;
const quote = value => '"' + String(value).replaceAll('"','""') + '"';

async function main() {
  const {SHOPIFY_SHOP,SHOPIFY_ADMIN_TOKEN,SHOPIFY_LOCATION_ID,STOCKWATCH_REORDER='5'}=process.env;
  if (!/^[a-z0-9][a-z0-9-]*\.myshopify\.com$/i.test(SHOPIFY_SHOP??'') ||
      !SHOPIFY_ADMIN_TOKEN || !/^\d+$/.test(SHOPIFY_LOCATION_ID??'') ||
      !/^\d{1,9}$/.test(STOCKWATCH_REORDER)) {
    throw new Error('Set SHOPIFY_SHOP, SHOPIFY_ADMIN_TOKEN and numeric SHOPIFY_LOCATION_ID.');
  }
  const endpoint='https://'+SHOPIFY_SHOP+'/admin/api/2026-10/graphql.json';
  const location='gid://shopify/Location/'+SHOPIFY_LOCATION_ID;
  const observed=new Date().toISOString();
  const lines=['sku,name,quantity,reorder_point,observed_at'];
  let cursor=null;
  for(let page=0;page<100;page++) {
    const response=await fetch(endpoint,{method:'POST',redirect:'error',
      headers:{'Content-Type':'application/json','X-Shopify-Access-Token':SHOPIFY_ADMIN_TOKEN},
      body:JSON.stringify({query,variables:{location,cursor}}),signal:AbortSignal.timeout(20000)});
    if(!response.ok) throw new Error('Shopify returned HTTP '+response.status+'.');
    const result=await response.json();
    const levels=result.data?.location?.inventoryLevels;
    if(result.errors?.length||!levels) throw new Error('Shopify returned an API error or an unavailable location.');
    for(const level of levels.nodes) {
      const sku=level.item.sku?.trim();
      const quantity=level.quantities.find(value=>value.name==='available')?.quantity;
      if(!sku||!Number.isInteger(quantity)) throw new Error('An inventory level has no SKU or available quantity.');
      lines.push([quote(sku),quote(sku),quantity,STOCKWATCH_REORDER,observed].join(','));
    }
    if(!levels.pageInfo.hasNextPage) {
      const csv=lines.join('\n')+'\n';
      parseCSV(csv);
      if(Buffer.byteLength(csv)>250000) throw new Error('The snapshot exceeds the dashboard import limit.');
      process.stdout.write(csv);
      return;
    }
    const next=levels.pageInfo.endCursor;
    if(!next||next===cursor) throw new Error('Shopify returned an invalid pagination cursor.');
    cursor=next;
  }
  throw new Error('Snapshot exceeds the safe pagination limit.');
}
try {await main();}
catch(error) {console.error(error.message);process.exitCode=1;}
