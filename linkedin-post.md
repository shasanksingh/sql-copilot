# SQL Copilot LinkedIn launch post

One invoice. Two payment records.

Join them, sum the invoice amount, and your revenue can double.

The SQL runs. The number looks believable. The business meaning is wrong.

That is the kind of problem I wanted to make easier to inspect when building SQL Copilot. 🔍

It turns business questions into read-only SQL and shows the planning and validation behind the answer.

For example:
“Show monthly paid invoice amount by client.”

Behind that sentence are several decisions:
Which amount? Which date? What counts as paid? How do invoices connect to clients?

Here is how the project handles that work:

→ Plan from the schema.
Resolve business terms, identify tables and columns, and follow registered relationships to build a query plan.

→ Use specialized agents.
Python components handle intent, entities, joins, SQL generation, validation, and coverage. Supported requests can produce SQL without calling an LLM.

→ Bring in NVIDIA Nemotron when useful.
The model can review plans, generate candidates, and repair SQL. Its output is checked against the schema and plan.

→ Show the evidence.
The workspace exposes selected data, join paths, coverage, confidence, and fallback details. Confidence comes from explicit checks—even without a model call—and is not a correctness guarantee.

→ Make missing context visible.
Ambiguous requests can ask for clarification. Generic SQL drafts are labeled separately from enterprise-schema-validated answers.

I brought it together in a workspace with a schema explorer, relationship graph, explainability views, SQL Repair, and SQL export.

Built with Next.js, TypeScript, Flask/ASGI, SQLite, and the NVIDIA API. Hosted through Cloudflare and an Oracle Cloud Docker backend, with authenticated sessions, CSRF protection, and admin-only private schema access.

The biggest lesson from this build: every business definition and join relationship deserves a test case.

📄 Swipe through the attached walkthrough for the architecture and product flow. The execution screen shows sample previews.

Try it: https://sql-copilot.pages.dev
Code: https://github.com/shasanksingh/sql-copilot

What is one business question you would use to stress-test a SQL copilot? I’m especially interested in tricky joins, ambiguous metrics, and missing context.

#SQL #GenerativeAI #DataEngineering #RAG #AIEngineering

---

## Carousel and publishing notes

The post above is the copy-ready caption. These notes are not part of the caption.

- Existing document: [SQL Copilot product walkthrough](output/pdf/sql-copilot-linkedin-product-walkthrough.pdf).
- Suggested document title: SQL Copilot: From Business Question to Reviewed SQL.
- Upload the PDF as a LinkedIn document, then paste the caption above.
- Preview the carousel alongside the caption. Check that the architecture slide distinguishes optional retrieval/model paths and that sample results are labeled accurately.
- Keep the workspace and repository links in the caption so readers can explore the implementation.
- After publishing, respond to technical questions with concrete examples from the project. The closing question invites discussion about real evaluation priorities.

## December 20 product update

The dashboard now includes a Quick SQL launcher, searchable activity with Valid/Review filters, and a confidence distribution for the selected range. The launcher pre-fills Copilot so the user can review the question before submitting. A reusable custom SVG icon and mobile layout refinements make navigation more consistent.

Confidence remains heuristic evidence from code. Dashboard buckets differ from backend acceptance bands, and a direct response can still have used an LLM. The execution screen remains a sample preview. Existing carousel screenshots reflect their original capture; update screenshots before presenting them as this release's UI.
