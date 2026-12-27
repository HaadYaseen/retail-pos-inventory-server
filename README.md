# Retail POS & Inventory API

Backend for a multi-branch retail point-of-sale and inventory system: products, stock, sales, warehouses, customer payments, and reports.

This repo is the Express/MongoDB API. Pair it with the matching UI: `retail-pos-inventory-client`.

## Local setup

1. Copy `.env.example` to `.env` and set `MONGO_DB_URL`, `JWT_SECRET`, and `PORT=4005`.
2. Install packages and seed the demo store:

```bash
npm install
npm run seed:demo
npm start
```

The API listens on [http://localhost:4005](http://localhost:4005).

## Demo accounts

| Role | Username |
| --- | --- |
| Admin | `demo` |
| Store Manager | `demo` |
| Warehouse Manager | `demo` |
| Salesman | `demo` |
| Customer | `demo` |

Use the role buttons on the client login page. Passwords stay hidden there.
