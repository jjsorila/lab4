# Lab 4 — Inventory and restock reports

A local game-store assistant built with React, Express, PostgreSQL/Sequelize, and Ollama. A Router delegates to Inventory, Supplier, FAQ, or Report.

Lab 4 adds the **Report Agent** and **Nexus Distribution**, a third mock supplier. Report identifies games from store inventory, then compares supplier offers for those games.

## How it works

```mermaid
flowchart TD
    Portal --> Router
    Router --> Report
    Router --> Inventory
    Router --> Supplier
    Router --> FAQ
    Report -->|1. Find games| Inventory
    Report -->|2. Compare offers| Supplier
    Inventory --> API["Inventory API"] --> DB[(PostgreSQL)]
    Supplier --> Suppliers["Apex / Vanguard / Nexus APIs"]
    FAQ --> Docs["Local Markdown policies"]
```

Report uses structured specialist methods to collect data. Code applies stock filters and computes supplier rankings. Answers preserve ties, use in-stock offers for restocking, and flag unavailable suppliers. Delivery lead times are estimates.

## Run locally

Requires Node.js **22.12+**, PostgreSQL, and Ollama. Run commands from the project root.

1. Run `npm install`.
2. Create a root `.env` from `.env.example` if needed and configure your database credentials. `DATABASE_URL` takes precedence over the individual `DB_*` settings.
3. Start PostgreSQL and run `npm run setup:db` to create the configured database.
4. Start Ollama and install the default models.

   ```sh
   ollama pull qwen2.5:3b
   ollama pull llama3.2:3b
   ollama pull granite4:3b
   ```

5. Run `npm start` and open **http://localhost:5173**.

Startup launches six services.

| Service | Default port |
| --- | --- |
| Inventory API | 4001 |
| Agent manager | 4002 |
| Apex Supply API | 4003 |
| Vanguard Wholesale API | 4004 |
| Nexus Distribution API | 4005 |
| Web portal | 5173 |

The inventory backend creates tables and inserts missing sample SKUs automatically. Existing SKU records are preserved. Set `SEED_ON_START=false` to disable seeding. Press Ctrl+C to stop the launcher and its services.

## Try a report

- “Which games are low in stock, and who can deliver each one fastest?”
- “Which games are sold out, and who has the lowest in-stock price for each?”
- “Which games have five copies or fewer, and which supplier has the most copies of each?”

For these requests, the status sequence is **Router → Report → Inventory → Supplier → Report → Ready**. Inventory-only reports skip Supplier.

See [TEST_PROMPTS.md](TEST_PROMPTS.md) for nine questions and expected results using the sample data.

## Configuration

Use the single root `.env`.

| Setting | Purpose |
| --- | --- |
| `REPORT_MODEL` | Report planning and writing, default `granite4:3b` |
| `ROUTER_MODEL` | Routing model, default `qwen2.5:3b` |
| `INVENTORY_MODEL`, `SUPPLIER_MODEL`, `FAQ_MODEL` | Specialist models, default `llama3.2:3b` |
| `SUPPLIER_*_URL`, `SUPPLIER_*_PORT`, `SUPPLIER_*_NAME` | Supplier endpoints and display names |
| `FAQ_DOCS_DIR` | Policy documents, default `./docs/faq` relative to the manager |

Restart startup after port or supplier-server changes. Restart the manager after editing FAQ documents. The default launcher watches backend code and root configuration.

Report planning uses temperature 0 and a structured schema. Writing uses temperature 0.25 with verified sentences and a fallback. The Report Agent omits the thinking parameter for Granite.

## Commands

| Command | Purpose |
| --- | --- |
| `npm start` | Start all six services |
| `npm start -- --no-watch` | Start services without backend watch restarts |
| `npm run setup:db` | Create the configured database |
| `npm run seed` | Insert missing sample inventory records |
| `npm test` | Run backend tests |
| `npm run test:coverage` | Check backend coverage against the 90% target |
| `npm run build` | Build the frontend |

To start Nexus independently, run `node --env-file=.env scripts/start-supplier.js nexus`.

## Boundaries

The portal uses read-only tools and fictional inventory, supplier catalogs, and store policies. It describes documented ordering procedures and supplier offers without placing orders.

Report currently selects games by stock category or threshold. Named-game lookups belong to the direct Inventory and Supplier specialists. Factual response formatting remains controlled.

The manager exposes `GET /api/health` and `POST /api/chat`. Chat returns replies and agent status updates through SSE. Services bind to loopback for local use.

See [Lab 4 PLAN.md](<Lab 4 PLAN.md>) for the implementation overview and [CONSTITUTION.md](CONSTITUTION.md) for shared project principles.
