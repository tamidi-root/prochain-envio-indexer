import { Production } from "generated";
import {
    bytes16ToUuid,
    bigintArrayToJson,
    bytes16ArrayToUuidJson,
    toProductionBatchId,
    toOrderId,
    toFulfillmentId,
    toTokenBalanceId,
    extractProductUuidFromTokenId,
} from "./utils";
import { recordProduction } from "./StatsHelpers";

const ZERO_ADDRESS = "0x0000000000000000000000000000000000000000";

//-- Production Events

Production.ProductionExecuted.handler(async ({ event, context }) => {
    const batchTokenId = event.params.batchTokenId;
    const id = toProductionBatchId(event.chainId, batchTokenId);
    const productionUuid = bytes16ToUuid(String(event.params.productionUuid));
    const productUuid = bytes16ToUuid(String(event.params.productUuid));
    const producer = String(event.params.producer).toLowerCase();

    //-- Count each batch once, even if the event were ever delivered twice.
    const isNew = !(await context.ProductionBatch.get(id));

    context.ProductionBatch.set({
        id,
        chainId: event.chainId,
        entity: producer,
        productionUuid,
        productUuid,
        batchTokenId,
        quantity: event.params.quantity,
        metadataUri: event.params.metadataUri,
        inputTokenIds: bigintArrayToJson(event.params.inputTokenIds),
        inputAmounts: bigintArrayToJson(event.params.inputAmounts),
        inputIngredientUuids: "[]",
        inputCount: event.params.inputTokenIds.length,
        expirationDate: BigInt(event.params.expirationDate),
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
    });

    if (isNew) {
        await recordProduction(context, {
            chainId: event.chainId,
            entity: producer,
            productUuid,
            quantity: event.params.quantity,
            blockTimestamp: event.block.timestamp,
        });
    }
});

Production.ProductionIngredients.handler(async ({ event, context }) => {
    const batchTokenId = event.params.batchTokenId;
    const id = toProductionBatchId(event.chainId, batchTokenId);

    const existing = await context.ProductionBatch.get(id);
    if (!existing) {
        return;
    }

    const uuids = (event.params.inputIngredientUuids as readonly string[]);

    context.ProductionBatch.set({
        ...existing,
        inputIngredientUuids: bytes16ArrayToUuidJson(uuids),
    });
});

//-- Order Events

Production.OrderCreated.handler(async ({ event, context }) => {
    const orderUuid = bytes16ToUuid(String(event.params.orderUuid));
    const id = toOrderId(event.chainId, orderUuid);

    const productUuids = (event.params.productUuids as readonly string[]).map((b) => bytes16ToUuid(b));
    const quantities = (event.params.quantities as readonly bigint[]).map((q) => q.toString());

    context.Order.set({
        id,
        chainId: event.chainId,
        consumer: String(event.params.consumer).toLowerCase(),
        supplier: String(event.params.supplier).toLowerCase(),
        orderUuid,
        status: "open",
        productUuids: JSON.stringify(productUuids),
        quantities: JSON.stringify(quantities),
        activeFulfillmentId: undefined,
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
    });
});

Production.OrderCancelled.handler(async ({ event, context }) => {
    const orderUuid = bytes16ToUuid(String(event.params.orderUuid));
    const id = toOrderId(event.chainId, orderUuid);

    const existing = await context.Order.get(id);
    if (!existing) {
        return;
    }

    context.Order.set({
        ...existing,
        status: "cancelled",
    });
});

//-- Fulfillment Events

Production.FulfillmentProposed.handler(async ({ event, context }) => {
    const fulfillmentId = event.params.fulfillmentId;
    const orderUuid = bytes16ToUuid(String(event.params.orderUuid));
    const fId = toFulfillmentId(event.chainId, fulfillmentId);

    context.Fulfillment.set({
        id: fId,
        chainId: event.chainId,
        fulfillmentId,
        orderUuid,
        supplier: String(event.params.supplier).toLowerCase(),
        consumer: String(event.params.consumer).toLowerCase(),
        status: "proposed",
        batchTokenIds: "[]",
        batchAmounts: "[]",
        proposedAt: BigInt(event.block.timestamp),
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
    });

    //-- Update order status to "proposed"
    const oId = toOrderId(event.chainId, orderUuid);
    const order = await context.Order.get(oId);
    if (order) {
        context.Order.set({
            ...order,
            status: "proposed",
            activeFulfillmentId: fulfillmentId,
        });
    }
});

Production.FulfillmentBatches.handler(async ({ event, context }) => {
    const fulfillmentId = event.params.fulfillmentId;
    const fId = toFulfillmentId(event.chainId, fulfillmentId);

    const existing = await context.Fulfillment.get(fId);
    if (!existing) {
        return;
    }

    context.Fulfillment.set({
        ...existing,
        batchTokenIds: bigintArrayToJson(event.params.batchTokenIds),
        batchAmounts: bigintArrayToJson(event.params.batchAmounts),
    });
});

Production.FulfillmentAccepted.handler(async ({ event, context }) => {
    const fulfillmentId = event.params.fulfillmentId;
    const fId = toFulfillmentId(event.chainId, fulfillmentId);

    const existing = await context.Fulfillment.get(fId);
    if (!existing) {
        return;
    }

    context.Fulfillment.set({
        ...existing,
        status: "accepted",
    });

    //-- Update order status to "fulfilled"
    const oId = toOrderId(event.chainId, existing.orderUuid);
    const order = await context.Order.get(oId);
    if (order) {
        context.Order.set({
            ...order,
            status: "fulfilled",
        });
    }
});

Production.FulfillmentRejected.handler(async ({ event, context }) => {
    const fulfillmentId = event.params.fulfillmentId;
    const fId = toFulfillmentId(event.chainId, fulfillmentId);

    const existing = await context.Fulfillment.get(fId);
    if (!existing) {
        return;
    }

    context.Fulfillment.set({
        ...existing,
        status: "rejected",
    });

    //-- Revert order status to "open"
    const oId = toOrderId(event.chainId, existing.orderUuid);
    const order = await context.Order.get(oId);
    if (order) {
        context.Order.set({
            ...order,
            status: "open",
            activeFulfillmentId: undefined,
        });
    }
});

Production.FulfillmentCancelled.handler(async ({ event, context }) => {
    const fulfillmentId = event.params.fulfillmentId;
    const fId = toFulfillmentId(event.chainId, fulfillmentId);

    const existing = await context.Fulfillment.get(fId);
    if (!existing) {
        return;
    }

    context.Fulfillment.set({
        ...existing,
        status: "cancelled",
    });

    //-- Revert order status to "open"
    const oId = toOrderId(event.chainId, existing.orderUuid);
    const order = await context.Order.get(oId);
    if (order) {
        context.Order.set({
            ...order,
            status: "open",
            activeFulfillmentId: undefined,
        });
    }
});

Production.FulfillmentExpired.handler(async ({ event, context }) => {
    const fulfillmentId = event.params.fulfillmentId;
    const fId = toFulfillmentId(event.chainId, fulfillmentId);

    const existing = await context.Fulfillment.get(fId);
    if (!existing) {
        return;
    }

    context.Fulfillment.set({
        ...existing,
        status: "expired",
    });

    //-- Revert order status to "open"
    const oId = toOrderId(event.chainId, existing.orderUuid);
    const order = await context.Order.get(oId);
    if (order) {
        context.Order.set({
            ...order,
            status: "open",
            activeFulfillmentId: undefined,
        });
    }
});

//-- ERC1155 Transfer Events → TokenBalance tracking

async function updateTokenBalance(
    context: any,
    chainId: number,
    entity: string,
    productUuid: string,
    delta: bigint,
) {
    const entityLower = entity.toLowerCase();
    const id = toTokenBalanceId(chainId, entityLower, productUuid);
    const existing = await context.TokenBalance.get(id);

    const currentBalance = (existing?.currentBalance ?? 0n) + delta;
    const highWaterMark = existing?.highWaterMark ?? 0n;

    context.TokenBalance.set({
        id,
        chainId,
        entity: entityLower,
        productUuid,
        currentBalance,
        highWaterMark: currentBalance > highWaterMark ? currentBalance : highWaterMark,
    });
}

Production.TransferSingle.handler(async ({ event, context }) => {
    const from = String(event.params.from);
    const to = String(event.params.to);
    const tokenId = event.params.id;
    const amount = event.params.value;
    const productUuid = extractProductUuidFromTokenId(tokenId);

    if (from !== ZERO_ADDRESS) {
        await updateTokenBalance(context, event.chainId, from, productUuid, -amount);
    }
    if (to !== ZERO_ADDRESS) {
        await updateTokenBalance(context, event.chainId, to, productUuid, amount);
    }
});

Production.TransferBatch.handler(async ({ event, context }) => {
    const from = String(event.params.from);
    const to = String(event.params.to);
    const ids = event.params.ids as readonly bigint[];
    const values = event.params.values as readonly bigint[];

    for (let i = 0; i < ids.length; i++) {
        const productUuid = extractProductUuidFromTokenId(ids[i]);
        const amount = values[i];

        if (from !== ZERO_ADDRESS) {
            await updateTokenBalance(context, event.chainId, from, productUuid, -amount);
        }
        if (to !== ZERO_ADDRESS) {
            await updateTokenBalance(context, event.chainId, to, productUuid, amount);
        }
    }
});
