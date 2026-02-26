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

After changing `config-staging.yaml` or `schema.graphql`:

```bash
pnpm codegen
```

## Tests

```bash
pnpm test
```

## Deployment

Mirror this repo to GitHub for Envio hosted service deployment. Update contract addresses and start blocks in `config-staging.yaml` / `config-production.yaml` after deploying contracts.

## Pre-requisites

- [Node.js v18+](https://nodejs.org/en/download/current)
- [pnpm v8+](https://pnpm.io/installation)
- [Docker Desktop](https://www.docker.com/products/docker-desktop/) (for local dev)
