# MedAImart documentation

Start with the [project README](../README.md) for the overview, quickstart and environment variables. The documents below go deeper. Each topic has one home; documents link to each other rather than repeat.

| Type | Document | Covers |
|---|---|---|
| Tutorial | [Quickstart](../README.md#quickstart) | Run the client and the server locally |
| How-to | [development.md](development.md) | Tests, a local MongoDB replica set, Docker, running without third-party keys, troubleshooting |
| How-to | [deployment.md](deployment.md) | Render, Vercel, the CI/CD pipeline, the keep-alive and order-expiry jobs |
| Reference | [api-reference.md](api-reference.md) | Every endpoint under `/api/v1`, grouped by resource |
| Reference | [Environment variables](../README.md#environment-variables) | Server and client configuration |
| Explanation | [architecture.md](architecture.md) | System architecture, request pipeline, data model, security model |
| Explanation | [flows.md](flows.md) | Medicine lifecycle, cart reservations, orders and payments, order expiry, rider pickup, wallet, disputes and reviews |
| Explanation | [rider-kyc.md](rider-kyc.md) | How the AI-assisted rider KYC decides, and what the admin still checks |

Client-specific documentation lives next to the client code:

| Document | Covers |
|---|---|
| [client/docs/ARCHITECTURE.md](../client/docs/ARCHITECTURE.md) | Folder layout, providers, API layer, auth and cart state |
| [client/docs/PAGES_AND_ROUTING.md](../client/docs/PAGES_AND_ROUTING.md) | Every route, its page and its guard |
| [client/docs/COMPONENTS.md](../client/docs/COMPONENTS.md) | Shared components and their props |
| [client/docs/THEMING.md](../client/docs/THEMING.md) | Light and dark themes, colour tokens, fonts, logo |

## Keeping these docs accurate

- When you add or change a route, update [api-reference.md](api-reference.md) in the same pull request.
- When you add an environment variable, add it to the tables in the [README](../README.md#environment-variables).
- When you change a status enum in `server/src/models/`, update the matching state diagram in [flows.md](flows.md).
- Diagrams are Mermaid blocks, which GitHub renders. Check a changed diagram with `npx -y @mermaid-js/mermaid-cli -i file.mmd -o out.svg` or at https://mermaid.live.
