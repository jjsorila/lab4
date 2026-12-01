# Lab 4 tested prompts

Run `npm start`. These exact questions passed earlier live checks using seeded inventory and tracked supplier catalogs. Questions 1–3 were also checked in sequence with conversation history. Start a fresh chat for the remaining alternatives. Accept equivalent concise wording and use current records if your data changes.

Every request starts at Router and ends at Ready. “Supplier” below means the report checks suppliers after identifying the games in Inventory.

| # | Question | Expected report |
| --- | --- | --- |
| 1 | Which games are low in stock, and who can deliver each one fastest? | GTA 6 (3 left): Vanguard and Nexus tie at 1 estimated day. Rainbow Six (5 left): Apex and Vanguard tie at 2 estimated days. Uses Supplier. |
| 2 | Which games are sold out, and who has the lowest in-stock price for each? | Call of Duty (0 left): Nexus at $44.00 wholesale per copy. Uses Supplier. |
| 3 | Which games have five copies or fewer, and which supplier has the most copies of each? | GTA 6 (3 left): Vanguard has 75. Rainbow Six (5 left): Apex and Vanguard have 25 each. Call of Duty (0 left): Nexus has 35. Uses Supplier. |
| 4 | Create me a report for low stocks and which supplier can deliver it quickly? | Same facts and route as #1. |
| 5 | Who can restock our low-stock games fastest? | Same facts and route as #1. |
| 6 | Give me a restock report for out-of-stock games with the cheapest supplier. | Same facts and route as #2. |
| 7 | Which supplier is cheapest for games we sold out of? | Same facts and route as #2. |
| 8 | Inventory report: which games have five units or fewer? | GTA 6: 3. Rainbow Six: 5. Call of Duty: 0. Skips Supplier. |
| 9 | Give me an inventory report showing games with five units or fewer, including sold-out titles. How many units do we have of each? | Same facts and route as #8. |

Expected stages are Router → Report → Inventory → Supplier → Report → Ready, with Supplier skipped for #8–9. Check store quantities, supplier quantities, prices, ties, and the latest requested comparison.
