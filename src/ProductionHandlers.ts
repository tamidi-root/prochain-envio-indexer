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
    toProductionRunId,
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
    const existing = await context.ProductionBatch.get(id);
    const isNew = !existing;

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
        runUuid: undefined,
        usedTokenIds: "[]",
        usedAmounts: "[]",
        burnedAmount: existing?.burnedAmount ?? 0n,
        useCount: existing?.useCount ?? 0,
        usedAmount: existing?.usedAmount ?? 0n,
        lastUsedAt: existing?.lastUsedAt,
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

//-- Production runs (produceRun): any inputs, one or more outputs. RunExecuted comes first in the transaction,
//-- then one RunOutputMinted per output, so each output reads its inputs from the run.

const ZERO_UUID = "0x" + "0".repeat(32);

Production.RunExecuted.handler(async ({ event, context }) => {
    const runUuid = bytes16ToUuid(String(event.params.runUuid));
    const entity = String(event.params.producer).toLowerCase();
    const inputs = event.params.inputs;
    const consumed = inputs.filter(([, , consume]) => consume);
    const used = inputs.filter(([, , consume]) => !consume);

    context.ProductionRun.set({
        id: toProductionRunId(event.chainId, runUuid),
        chainId: event.chainId,
        runUuid,
        entity,
        consumedTokenIds: bigintArrayToJson(consumed.map(([tokenId]) => tokenId)),
        consumedAmounts: bigintArrayToJson(consumed.map(([, amount]) => amount)),
        usedTokenIds: bigintArrayToJson(used.map(([tokenId]) => tokenId)),
        usedAmounts: bigintArrayToJson(used.map(([, amount]) => amount)),
        inputIngredientUuids: bytes16ArrayToUuidJson(consumed.map(([, , , ingredient]) => ingredient || ZERO_UUID)),
        outputCount: Number(event.params.outputCount),
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
    });

    //-- Usage of each used lot (an asset): one LotUse per use, and running totals on the lot itself
    for (let i = 0; i < inputs.length; i++) {
        const [tokenId, amount, consume] = inputs[i];
        if (consume) continue;
        context.LotUse.set({
            id: `${event.chainId}-${runUuid}-${i}`,
            chainId: event.chainId,
            lotTokenId: tokenId,
            entity,
            runUuid,
            amount,
            blockTimestamp: BigInt(event.block.timestamp),
        });
        const lotId = toProductionBatchId(event.chainId, tokenId);
        const lot = await context.ProductionBatch.get(lotId);
        if (lot) {
            context.ProductionBatch.set({
                ...lot,
                useCount: lot.useCount + 1,
                usedAmount: lot.usedAmount + amount,
                lastUsedAt: BigInt(event.block.timestamp),
            });
        }
    }
});

Production.RunOutputMinted.handler(async ({ event, context }) => {
    const batchTokenId = event.params.batchTokenId;
    const id = toProductionBatchId(event.chainId, batchTokenId);
    const runUuid = bytes16ToUuid(String(event.params.runUuid));
    const productUuid = bytes16ToUuid(String(event.params.productUuid));
    const producer = String(event.params.producer).toLowerCase();
    const run = await context.ProductionRun.get(toProductionRunId(event.chainId, runUuid));

    const existing = await context.ProductionBatch.get(id);
    const consumedIds: string[] = JSON.parse(run?.consumedTokenIds ?? "[]");

    context.ProductionBatch.set({
        id,
        chainId: event.chainId,
        entity: producer,
        productionUuid: bytes16ToUuid(String(event.params.productionUuid)),
        productUuid,
        batchTokenId,
        quantity: event.params.quantity,
        metadataUri: event.params.metadataUri,
        inputTokenIds: run?.consumedTokenIds ?? "[]",
        inputAmounts: run?.consumedAmounts ?? "[]",
        inputIngredientUuids: run?.inputIngredientUuids ?? "[]",
        inputCount: consumedIds.length,
        expirationDate: BigInt(event.params.expirationDate),
        runUuid,
        usedTokenIds: run?.usedTokenIds ?? "[]",
        usedAmounts: run?.usedAmounts ?? "[]",
        burnedAmount: existing?.burnedAmount ?? 0n,
        useCount: existing?.useCount ?? 0,
        usedAmount: existing?.usedAmount ?? 0n,
        lastUsedAt: existing?.lastUsedAt,
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
    });

    if (!existing) {
        await recordProduction(context, {
            chainId: event.chainId,
            entity: producer,
            productUuid,
            quantity: event.params.quantity,
            blockTimestamp: event.block.timestamp,
        });
    }
});

Production.LotsBurned.handler(async ({ event, context }) => {
    const entity = String(event.params.entity).toLowerCase();
    const { tokenIds, amounts } = event.params;
    for (let i = 0; i < tokenIds.length; i++) {
        context.LotBurn.set({
            id: `${event.chainId}-${event.transaction.hash}-${event.logIndex}-${i}`,
            chainId: event.chainId,
            entity,
            lotTokenId: tokenIds[i],
            amount: amounts[i],
            reason: Number(event.params.reason),
            note: event.params.note,
            txHash: event.transaction.hash,
            blockTimestamp: BigInt(event.block.timestamp),
        });
        const lot = await context.ProductionBatch.get(toProductionBatchId(event.chainId, tokenIds[i]));
        if (lot) context.ProductionBatch.set({ ...lot, burnedAmount: lot.burnedAmount + amounts[i] });
    }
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
