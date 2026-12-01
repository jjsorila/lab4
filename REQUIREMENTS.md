# Lab 4 requirements

Build inventory and restock reports using verified store and supplier data. See [Lab 4 PLAN.md](<Lab 4 PLAN.md>) for the architecture and [TEST_PROMPTS.md](TEST_PROMPTS.md) for example questions.

## Expected behavior

- Router selects Report when supplier comparisons depend on first identifying games from store inventory, or when an explicit inventory report is requested.
- Report obtains matching games through Inventory before requesting offers through Supplier. Each specialist owns access to its data source.
- Reports support low stock, sold out, both categories, all games, and inventory summaries. A custom quantity threshold is supported.
- Low stock means positive stock at or below the configured threshold. Sold out means zero. Inclusive requests such as “five or fewer” include zero unless the user excludes it.
- Supplier comparisons support fastest delivery, lowest wholesale price, most available stock, or all three. Apex Supply, Vanguard Wholesale, and Nexus Distribution participate.
- Restock recommendations use offers with positive stock. Include every tied winner and qualify comparisons when suppliers are unavailable.
- Inventory-only reports and empty inventory results skip supplier retrieval.
- The latest explicit question controls the stock filter and comparison. Conversation history clarifies references.
- Answers are short and distinguish store quantities, supplier quantities, wholesale prices, and estimated lead times.
- Invalid or unsupported plans receive a clarification. Explicit inventory-only threshold requests can use the verified code fallback.
- The portal shows actual execution stages and returns to Ready when the request ends.
- Requests support cancellation and bounded service timeouts. Failed writing falls back to verified report lines.

## Setup and acceptance

- Use one root configuration file and configurable models, ports, and supplier endpoints. The default Report model is Granite 4 3B.
- Start all six local services with `npm start`.
- Backend statements, branches, functions, and lines each meet the 90% coverage target.
- Verify all nine questions in TEST_PROMPTS against the current implementation. Check questions 1–3 together in one conversation.

## Current limits

Report selects stock categories and thresholds. Direct Inventory and Supplier specialists handle named-game lookups. Report writing uses controlled factual sentences. The portal provides read-only information.
