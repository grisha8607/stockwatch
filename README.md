# STOCKWATCH — Inventory Control

[Open the live demo](https://grisha8607.github.io/stockwatch/)

![Stock reconciliation and quantity history](preview.jpg)

Compare storefront and supplier quantities, identify missing SKUs and mismatches, and review low or stale stock. Select a product to see source timestamps, reorder levels and historical observations.

## Run locally

Serve the directory with a static HTTP server, for example python -m http.server 8792, and open http://127.0.0.1:8792. The dashboard starts with synthetic source snapshots.

## Import

Select Storefront or Supplier and upload a complete CSV snapshot. The required columns, in order, are sku,name,quantity,reorder_point,observed_at. Quantities may be signed integers, while reorder points must be non-negative integers and timestamps must include an ISO 8601 time and timezone. Duplicate SKUs and older or conflicting observations are rejected. SKUs omitted from the new snapshot become unavailable for that source. The downloaded sample replaces the selected source with two records.

Quantities at or below their source reorder point are low. Records older than 24 hours are stale. A missing source is included in discrepancy totals. Imports and up to 30 snapshots per source are stored in the browser. 


## Shopify storefront source

The optional Node.js exporter reads available inventory for one Shopify location through the Admin GraphQL API. Provide SHOPIFY_SHOP (your myshopify.com hostname), SHOPIFY_ADMIN_TOKEN with access to inventory and location data, and SHOPIFY_LOCATION_ID (numeric ID) in the process environment. STOCKWATCH_REORDER defaults to 5. The export uses the SKU as its display name. Run node shopify-export.mjs and save standard output as UTF-8 CSV, then import it as Storefront. The token stays outside the browser. The exporter was validated locally without a live store.

[Shopify inventory level reference](https://shopify.dev/docs/api/admin-graphql/latest/objects/InventoryLevel)
