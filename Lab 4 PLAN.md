# Lab 4: Planner Pattern

> **Governance:** Governed by the shared project `CONSTITUTION.md` (Single root `.env`, Git portability across machines, Sequelize ORM, `json-server` mock suppliers, Registry/Strategy/Factory patterns, dynamic SSE status, and $\ge 90\%$ backend-only Vitest coverage).

## Goal

Extend the Lab 3 Multi-Agent Router architecture with a **Report Agent** implementing the **Planner Pattern**, and add a third mock supplier (**Nexus Distribution**) under the **Supplier Agent**. The Report Agent handles complex, multi-step reporting requests where Step 2 depends on Step 1's output (such as *"Create me a report for low stocks and which supplier can deliver it quickly?"*). Give `granite4:3b` freedom over report tone, structure, and practical phrasing while keeping all stock counts, prices, lead times, and supplier rankings strictly grounded in verified specialist data.

## 1. Architecture Overview (Multi-Agent Router + Planner Pattern)

Lab 4 registers a fourth specialist—the **Report Agent (Planner)**—into `routerAgentService.js`'s `agentRegistry`. Unlike the Router's parallel fan-out for independent hybrid queries, the Report Agent orchestrates **dependent, ordered workflows** by calling the existing **Inventory Agent** and **Supplier Agent** sequentially, then synthesizing a cohesive report.

### System overview

The Router chooses the right agent. Inventory, Supplier, and FAQ answer their own questions directly. For a dependent reporting task, the Router selects the Report Agent, which coordinates Inventory and Supplier as shown in the workflow below.

```mermaid
flowchart TB
    User([User]) -->|Request a low-stock restock report| Portal["Inventory Web Portal<br/>:5173"]
    Portal --> Router

    subgraph Manager["Ollama-backed agents - Inventory Manager :4002"]
        Router["Router Agent<br/>Orchestrator"]
        Report["Report Agent<br/>Planner"]
        Supplier["Supplier Agent"]
        Inventory["Inventory Agent"]
        FAQ["FAQ Agent"]

        Router --> Report
        Router --> Supplier
        Router --> Inventory
        Router --> FAQ

        Report -.->|1. Find target stock items| Inventory
        Report -.->|2. Compare suppliers for those items| Supplier
    end

    Inventory --> BE["Inventory-BE API<br/>:4001 - Sequelize"]
    BE --> DB[("PostgreSQL<br/>inventory_db")]

    subgraph SupplierAPIs["Supplier APIs - read-only json-server"]
        Apex["Apex Supply<br/>:4003"]
        Vanguard["Vanguard Wholesale<br/>:4004"]
        Nexus["Nexus Distribution<br/>:4005"]
    end
    Supplier --> Apex
    Supplier --> Vanguard
    Supplier --> Nexus

    FAQ --> Docs["Document Storage<br/>Local Markdown files<br/>inventory-manager/docs/faq"]
```

**Solid arrows** show direct delegation or data access. **Dashed arrows** show the Report Agent calling existing specialists: Inventory first, then Supplier using the returned product list. The Router can still call those specialists directly for simpler questions.

This follows the reference architecture: Report connects to both Inventory and Supplier; Supplier connects to three APIs; Inventory connects through its backend to PostgreSQL; FAQ connects to document storage. FAQ storage uses the local Markdown option specified in this plan.

Ollama supplies model inference; the manager runs agent orchestration and tools. Replies and live status updates return through SSE, with return arrows omitted here for readability. Ports are defaults from root `.env`.

### Report workflow: Inventory first, Supplier second

For **"Report low-stock games and their fastest suppliers"**, the Supplier step needs the product list returned by Inventory. These two steps are dependent; they do not start together.

```mermaid
sequenceDiagram
    participant Router as Router Agent
    participant Report as Report Agent
    participant Inventory as Inventory Agent
    participant Supplier as Supplier Agent

    Router->>Report: Create a low-stock restock report
    Report->>Report: Build and validate the plan
    Report->>Inventory: Find the target inventory items
    Inventory-->>Report: Verified products, stock and status

    alt No matching items
        Report->>Report: Prepare an empty-result summary
    else Matching items found
        Report->>Supplier: Compare suppliers for those products
        Supplier-->>Report: Verified quotes, listed lead times and warnings
    end

    Report->>Report: Write the report from verified facts
    Report->>Report: Check facts and use a fallback if needed
    Report-->>Router: Return the final report
```

Supplier lookups for the returned products can run in parallel **after** Inventory finishes. Independent hybrid questions still use the Router's existing parallel delegation. FAQ remains a separate specialist; it is not part of this stock-and-supplier report workflow.

### Model Strategy & Response Ownership (Swappable via Root `.env`)

| Agent Role | Root `.env` Variable | Default Model | Approx. Size | Response Ownership | 
| ----- | ----- | ----- | ----- | ----- | 
| **Router Agent** | `ROUTER_MODEL` | `qwen2.5:3b` | ~1.9 GB | Lightweight intent classification, conversation, and delegation (`delegate_to_report_agent` added). | 
| **Report Agent (Planner)** | `REPORT_MODEL` | **`granite4:3b`** | ~2.1 GB | Multi-step planning (`temperature: 0.0`) + natural, grounded report writing (`temperature: 0.25`) with the `think` parameter omitted for Granite. | 
| **Inventory Agent** | `INVENTORY_MODEL` | `llama3.2:3b` | ~2.0 GB | Reused unchanged; supplies verified internal stock, thresholds, and retail prices. | 
| **Supplier Agent** | `SUPPLIER_MODEL` | `llama3.2:3b` | ~2.0 GB | Reused with 3rd supplier added; supplies verified wholesale stock, quotes, and listed lead times across all 3 suppliers. | 
| **FAQ Agent** | `FAQ_MODEL` | `llama3.2:3b` | ~2.0 GB | Reused unchanged; handles documented store policies independently. | 

## 2. Adding the 3rd Supplier: Nexus Distribution (`:4005`)

Extend the local `json-server` mock supplier pool from 2 to 3 suppliers so restock reports and 3-way supplier comparisons have richer tradeoffs (fast delivery vs. lowest wholesale price vs. stock depth).

### Configuration (`root .env` & `.env.example`)

* `SUPPLIER_NEXUS_PORT=4005`
* `SUPPLIER_NEXUS_URL=http://localhost:4005`
* `REPORT_MODEL=granite4:3b`

### Mock Catalog (`suppliers/nexus-distribution.json`)

Positioned with a **joint-shortest listed lead time** for *GTA 6* (1 day, tied with Vanguard Wholesale) and a **shortest listed lead time** for *Call of Duty* (2 days), while out of stock on *Rainbow Six* (0 units) to test in-stock lead-time filtering:

```json
{
  "products": [
    {
      "id": 1,
      "sku": "GAME-GTA6",
      "name": "GTA 6",
      "stock": 25,
      "wholesalePrice": 46.50,
      "leadTimeDays": 1
    },
    {
      "id": 2,
      "sku": "GAME-ELDEN",
      "name": "Elden Ring",
      "stock": 50,
      "wholesalePrice": 37.99,
      "leadTimeDays": 3
    },
    {
      "id": 3,
      "sku": "GAME-HOGWARTS",
      "name": "Hogwarts Legacy",
      "stock": 18,
      "wholesalePrice": 31.50,
      "leadTimeDays": 2
    },
    {
      "id": 4,
      "sku": "GAME-R6",
      "name": "Rainbow Six",
      "stock": 0,
      "wholesalePrice": 17.50,
      "leadTimeDays": 1
    },
    {
      "id": 5,
      "sku": "GAME-COD",
      "name": "Call of Duty",
      "stock": 35,
      "wholesalePrice": 44.00,
      "leadTimeDays": 2
    }
  ]
}
```

### Supplier Client & Prompt Wiring

* Register `{ name: 'Nexus Distribution', url: process.env.SUPPLIER_NEXUS_URL }` alongside `Apex Supply` and `Vanguard Wholesale` in `config/suppliers.js`.
* Because `supplierClientService.js` uses `Promise.allSettled` and `supplierAgent/prompt.js` injects `supplierNames` dynamically, all 3 suppliers automatically participate in lookups, comparisons, outage warnings, and lead-time rankings with zero hardcoded supplier names.
* Extend the existing cross-platform `scripts/start.js` launcher used by `npm start` to launch 6 processes: `BE` (`:4001`), `SUP1` (`:4003`), `SUP2` (`:4004`), `SUP3` (`:4005`), `MANAGER` (`:4002`), and `UI` (`:5173`).

## 3. Report Agent: Planner–Executor Flow & Natural Grounding

To keep `granite4:3b` **natural and flexible** without inventing numbers, prices, or delivery promises, separate **execution/data collection** from **report writing**:

### Step-by-Step Execution Flow (`reportAgentService.js`)

1. **Input Sanitization:** Sanitize the user's request and recent history using shared `guardrails.js`.
2. **Planning Pass (`temperature: 0.0`):**
   * `granite4:3b` classifies the reporting goal into a small, internal validated JSON plan (with a clarification if the plan is invalid):
     * `inventoryScope`: `'low_stock' | 'out_of_stock' | 'low_and_out_of_stock' | 'all' | 'summary'`
     * `supplierMetric`: `'fastest' | 'cheapest' | 'highest_stock' | 'all' | 'none'`
     * `threshold`: optional numeric low-stock threshold if specified by the user.
3. **Dependent Step 1 — Inventory Execution:**
   * Emit SSE status `Inventory Agent - {INVENTORY_MODEL}`.
   * Invoke the Inventory layer/agent to fetch the exact target items (e.g., low-stock games: *GTA 6* at 3 units, *Rainbow Six* at 5 units; or out-of-stock *Call of Duty* at 0 units).
   * If Step 1 returns 0 items matching the criteria (e.g., no out-of-stock games), skip Step 2 and pass the empty-result state directly to the writer so it reports that no items matched the requested inventory criteria, without making claims about other stock categories.
4. **Dependent Step 2 — Supplier Execution (Driven by Step 1 Output):**
   * Emit SSE status `Supplier Agent - {SUPPLIER_MODEL}`.
   * For each product returned in Step 1, compare matching SKUs using one parallel supplier catalog snapshot from `supplierClientService`. Skip this step for inventory-only reports.
   * Code builds a **verified report data bundle** containing only pre-computed facts: each game's internal stock/status, per-supplier stock/wholesalePrice/leadTimeDays, pre-computed `fastestDelivery` (in-stock only), `priceLeader`, `stockLeader`, and any supplier outage warnings.
5. **Natural Report Writing Pass (`temperature: 0.25`):**
   * Emit SSE status `Report Agent - granite4:3b`.
   * Give `granite4:3b` the user's original question and the verified report data bundle.
   * **Response style:** Lead with the answer. Aim for one or two sentences for a simple question or one short line per game. Choose natural wording and include only facts relevant to the request. Briefly qualify comparisons when a supplier is unavailable.
   * **Factual Boundaries:** Instruct `granite4:3b` to use **only** the verified bundle—never invent stock counts, prices, lead times, or suppliers, never promise guaranteed arrival dates (listed lead times are catalog estimates), and never claim an order was placed.
6. **Conservative Grounding Check & Fallback (`reportGrounding.js`):**
   * Verify each reported fact against its product/SKU, supplier, field, and value in the verified bundle; matching numbers or names alone is insufficient. Check rankings, ties, price type, stock eligibility, completeness, outage warnings, and unsupported action/delivery claims.
   * If validation fails or the writing call errors out, fall back cleanly to a readable, code-formatted report generated directly from the verified bundle.

## 4. Router Integration & Dynamic SSE Status Sequence

* **Router Tool (`routerTools.js`):** Add `delegate_to_report_agent` for multi-step reporting requests (e.g., *"Create a report..."*, *"restock plan"*, *"which low-stock/out-of-stock items need restocking and which supplier is fastest/cheapest?"*).
* **Router Prompt & Fallback (`routerAgent/prompt.js` & `routerAgentService.js`):**
  * Route multi-step report/restock-plan queries to `delegate_to_report_agent` rather than running Inventory and Supplier in parallel with uncoordinated queries.
  * Keep simple single-item or independent hybrid queries routing directly to `inventory`, `supplier`, or `faq` as in Labs 2 and 3.
* **Dynamic SSE Status Flow (Zero Frontend Changes):**
  * `Ready` $\rightarrow$ `Router Agent - qwen2.5:3b` $\rightarrow$ `Report Agent - granite4:3b` (planning) $\rightarrow$ `Inventory Agent - llama3.2:3b` (Step 1) $\rightarrow$ `Supplier Agent - llama3.2:3b` (Step 2) $\rightarrow$ `Report Agent - granite4:3b` (writing) $\rightarrow$ `Ready`.
  * `GET /api/health` automatically lists `Report Agent - granite4:3b` by iterating over `agentRegistry`.

## 5. Updated Directory Structure (Lab 3 -> Lab 4)

Items are tagged `[REUSED]`, `[UPDATED]`, or `[NEW]`:

```text
inventory-tool-use/
├── .env                                  # [UPDATED] Adds REPORT_MODEL=granite4:3b, SUPPLIER_NEXUS_PORT/URL
├── .env.example                          # [UPDATED] Documents Lab 4 variables
├── package.json                          # [UPDATED] 6-process Node launcher (adds SUP3 json-server on :4005)
├── suppliers/
│   ├── apex-supply.json                  # [REUSED] (:4003)
│   ├── vanguard-wholesale.json           # [REUSED] (:4004)
│   └── nexus-distribution.json           # [NEW] 3rd mock supplier (:4005)
├── inventory-be/                         # [REUSED] Sequelize ORM + PostgreSQL (:4001)
├── inventory-manager/
│   ├── docs/faq/                         # [REUSED] Local Markdown FAQ corpus
│   ├── src/
│   │   ├── tools/
│   │   │   ├── routerTools.js            # [UPDATED] Adds delegate_to_report_agent
│   │   │   ├── inventoryTools.js         # [REUSED]
│   │   │   ├── supplierTools.js          # [REUSED]
│   │   │   └── faqTools.js               # [REUSED]
│   │   ├── services/
│   │   │   ├── guardrails.js             # [REUSED]
│   │   │   ├── ollamaService.js          # [REUSED] Supports modelOverride, per-pass temperature and omission of think for Granite
│   │   │   ├── agentRunner.js            # [REUSED]
│   │   │   ├── inventoryClientService.js # [REUSED]
│   │   │   ├── supplierClientService.js  # [UPDATED] Configured with all 3 suppliers (Apex, Vanguard, Nexus)
│   │   │   ├── faqDocumentService.js     # [REUSED]
│   │   │   ├── routerAgent/
│   │   │   │   ├── routerAgentService.js # [UPDATED] Registers delegate_to_report_agent in agentRegistry
│   │   │   │   └── prompt.js             # [UPDATED] Adds report/restock-plan routing rules
│   │   │   ├── inventoryAgent/           # [REUSED]
│   │   │   ├── supplierAgent/            # [REUSED] Automatically injects all 3 supplier names
│   │   │   ├── faqAgent/                 # [REUSED]
│   │   │   └── reportAgent/              # [NEW] Planner Pattern specialist
│   │   │       ├── reportAgentService.js # [NEW] Strategy { id, name, model, handleQuery }: plan -> Inventory -> Supplier -> write
│   │   │       ├── reportGrounding.js    # [NEW] Conservative fact/number/outage verifier + code-formatted fallback
│   │   │       └── prompt.js             # [NEW] Planning prompt (0.0) & natural report-writing prompt (0.25)
│   │   └── server.js                        # [UPDATED] Wires Nexus Distribution + reportAgent into agentRegistry
│   └── tests/
│       └── services/
│           ├── supplierClientService.test.js # [UPDATED] Covers 3-supplier comparisons & partial outage
│           ├── routerAgentService.test.js    # [UPDATED] Covers delegate_to_report_agent routing
│           ├── reportGrounding.test.js       # [NEW] Covers valid prose, hallucinated numbers/promises & fallback
│           └── reportAgentService.test.js    # [NEW] Covers dependent Step 1 -> Step 2 flow, empty stock, outage & SSE transitions
└── inventory-fe/                         # [REUSED] Dynamic badge shows Report Agent automatically (No UI tests)
```

## 6. Implementation & Verification Plan

1. **Add 3rd Supplier:** Create `suppliers/nexus-distribution.json`, add `SUPPLIER_NEXUS_PORT/URL` to `.env` / `.env.example`, extend the existing `scripts/start.js` launcher, and wire `Nexus Distribution` into `server.js`.
2. **Build `reportAgent/`:** Implement `prompt.js`, `reportGrounding.js`, and `reportAgentService.js` using Factory DI (`createReportAgentService({ ollamaService, inventoryAgent, supplierAgent, model })`).
3. **Register in Router:** Add `delegate_to_report_agent` to `routerTools.js`, update `routerAgent/prompt.js` and deterministic fallback in `routerAgentService.js`, and register `reportAgent` in `server.js`.
4. **Backend Unit Tests & Coverage:** Add `reportAgentService.test.js` and `reportGrounding.test.js`, update `supplierClientService.test.js` and `routerAgentService.test.js`, and run `npm run test:coverage` confirming $\ge 90\%$ overall statements, branches, functions, and lines (backend only, no `Uncovered Line #s` column).
5. **Manual Verification (`http://localhost:5173`):**
   * *"Create me a report for low stocks and which supplier can deliver it quickly?"* -> SSE transitions `Router` $\rightarrow$ `Report Agent - granite4:3b` $\rightarrow$ `Inventory Agent` $\rightarrow$ `Supplier Agent` $\rightarrow$ `Report Agent - granite4:3b` $\rightarrow$ `Ready`; identifies *GTA 6* (3 units, shortest listed lead time with stock: **Vanguard Wholesale / Nexus Distribution**, tied at 1 day) and *Rainbow Six* (5 units, Nexus is out of stock so fastest in-stock is **Apex Supply** / **Vanguard Wholesale**), reported in one short line per game with listed lead times described as estimates. Accept equivalent concise wording that preserves stock counts, eligibility, and all ties.
   * *"Give me a restock report for out-of-stock games with the cheapest supplier."* -> identifies *Call of Duty* (0 units) and reports the lowest wholesale quote among suppliers with stock, including ties.
   * Stop `SUP3` (`:4005`) and re-run the low-stock report -> report still completes with **Apex Supply** and **Vanguard Wholesale** while explicitly noting that **Nexus Distribution** was unavailable.