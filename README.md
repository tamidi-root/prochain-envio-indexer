# Supply Chain Envio Indexer

Indexes on-chain events from Entity, Product, and Production smart contracts on Base L2 for the supply chain traceability system.

## Indexed Events

- **Entity**: `EntityRegistered`, `EntityMetadataUpdated`
- **Product**: `ProductRegistered`, `ProductMetadataUpdated`
- **Production**: `ProductionExecuted`, `ProductionIngredients`, `OrderCreated`, `OrderCancelled`, `FulfillmentProposed`, `FulfillmentBatches`, `FulfillmentAccepted`, `FulfillmentRejected`, `FulfillmentCancelled`, `FulfillmentExpired`

## Setup

```bash
pnpm install
pnpm codegen
```

## Development

```bash
pnpm dev
```

Visit http://localhost:8080 for the GraphQL Playground (local password: `testing`).

## Regenerate types

After changing `config.yaml` or `schema.graphql`:

```bash
pnpm codegen
```

## Tests

```bash
pnpm test
```

## Explorer statistics

The hosted indexer does not serve `_aggregate` queries, so the counters the explorer
(track.prochain.network) shows are kept by the handlers in `src/StatsHelpers.ts`.
Every stats entity is keyed per chain; always filter by `chainId` (8453 = Base, 84532 = Base Sepolia).
Days are UTC: `day = floor(blockTimestamp / 86400)`.

| Entity | Use |
|---|---|
| `GlobalStats` (id = chainId) | totals: productions, units, producers, products, entities |
| `DailyStats` | sparkline; "last 24h" and "this week" deltas |
| `EntityStats` / `ProductStats` | all-time top producers / products (`order_by: {productionCount: desc}`) |
| `DailyEntityStats` / `DailyProductStats` | top producers / products over the last N days (sum client-side) |

`ProductionBatch.inputCount` (0 = raw), `expirationDate` and `txHash` are indexed for the explorer's filters and search.

## Deployment

Mirror this repo to GitHub for Envio hosted service deployment. Update contract addresses and start blocks in `config.yaml` after deploying contracts.

## Pre-requisites

- [Node.js v18+](https://nodejs.org/en/download/current)
- [pnpm v8+](https://pnpm.io/installation)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (for local dev)
