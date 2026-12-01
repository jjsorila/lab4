# Lab 4 — Plan inventory and supplier reports

## Goal

Identify games from store inventory, then compare suppliers for those games.

## Flow

```mermaid
flowchart TD
    Portal --> Router
    Router --> Report["Report Agent"]
    Router --> Inventory["Inventory Agent"]
    Router --> Supplier["Supplier Agent"]
    Router --> FAQ["FAQ Agent"]
    Report -->|1. Get inventory| Inventory
    Report -->|2. Get supplier offers| Supplier
    Inventory --> API["Inventory API"] --> DB[(PostgreSQL)]
    Supplier --> Suppliers["Apex, Vanguard, Nexus APIs"]
    FAQ --> Docs["Markdown documents"]
```

## Implementation

- Add Nexus Distribution to supplier configuration and local startup.
- Register Report in the Router. Select it when supplier comparisons depend on first identifying games from inventory, or for explicit inventory reports.
- Use `REPORT_MODEL=granite4:3b`. Planning uses temperature 0 and a structured schema. Report writing uses temperature 0.25. Omit the thinking parameter for Granite.
- Validate a plan containing inventory scope, optional threshold, and supplier metric.
- Supported scopes are low stock, sold out, both, all, and summary. Metrics are fastest, cheapest, highest stock, all, and none.
- Explicit filters in the latest question override earlier context. “Sold out” selects zero. “Five or fewer” includes zero. Plain low stock selects positive stock up to each product's threshold.
- Report calls Inventory's structured reporting method first. If items match and suppliers are requested, it calls Supplier's reporting method. Each specialist owns its client access.
- Supplier retrieves catalogs in parallel. Report matches offers by SKU and calculates rankings. Use in-stock offers, preserve ties, and flag unavailable suppliers.
- Skip supplier retrieval for inventory-only reports or empty inventory results.
- Produce short, verified sentences. Model writing may arrange those sentences. Fall back to the verified lines if writing fails.
- Emit actual stages through Router to the portal. Propagate cancellation and use client timeouts.
- Return a clarification for invalid plans. Explicit inventory-only threshold requests have a code fallback.

## Current limits

Named-game selection is supported by the direct specialists. The Report plan currently selects stock categories and thresholds. Its prose uses controlled factual sentences.

## Examples

Use the nine verified questions and expected facts in [TEST_PROMPTS.md](TEST_PROMPTS.md).

## Shared rules

Follow [CONSTITUTION.md](CONSTITUTION.md). Configure database credentials, models, and service URLs in the root `.env`. Start locally with `npm start`.

Keep each agent responsible for its own data. Use `guardrails.js` for input and history checks and `agentRunner.js` for shared tool execution. Prompts explain intent and tone. Code validates tool calls and computes facts.

Answer directly and briefly. Preserve important conditions, ties, missing records, and unavailable sources. Use current tools or documents as evidence. Conversation history only clarifies references.

## Verification

Run `npm run test:coverage`. Backend statements, branches, functions, and lines must each reach 90%. Check real API requests and status updates. Perform basic frontend availability checks and close services started for verification.
