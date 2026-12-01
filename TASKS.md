# Lab 4 tasks

Implementation checklist for [requirements.md](requirements.md) and [Lab 4 PLAN.md](<Lab 4 PLAN.md>). Use [TEST_PROMPTS.md](TEST_PROMPTS.md) for manual checks.

## Implementation

- [x] Add Nexus Distribution's catalog, configuration, and startup process.
- [x] Register Report with Router and prioritize dependent report requests.
- [x] Configure Granite with a structured planning schema.
- [x] Apply explicit stock filters and supplier metrics from the latest question.
- [x] Route Report data collection through Inventory and Supplier's structured methods.
- [x] Keep client access inside the corresponding specialist.
- [x] Match games by SKU and compute rankings from in-stock offers.
- [x] Preserve ties and supplier-outage warnings.
- [x] Skip Supplier for inventory-only reports or empty results.
- [x] Provide concise factual replies, writing fallbacks, and invalid-plan clarification.
- [x] Forward execution status and propagate cancellation and client timeouts.

## Verification

- [x] Add regression checks for stock boundaries, routing, metric changes, ties, outages, and invalid plans.
- [x] Pass 148 backend tests after the specialist-delegation change, with all coverage metrics above 96%.
- [x] Rerun all nine prompts through the live Router after the specialist-delegation change. Final live rerun passed 9/9 after that change on 2026-12-01.
- [x] Confirm questions 1–3 work together with conversation history after the delegation change.
- [x] Confirm actual status stages and basic portal availability during that final live run.
- [x] Close services started for the final verification.
