import { Product } from "generated";
import { bytes16ToUuid, toProductId } from "./utils";
import { recordProductRegistered } from "./StatsHelpers";

Product.ProductRegistered.handler(async ({ event, context }) => {
    const productUuid = bytes16ToUuid(String(event.params.productUuid));
    const tokenId = BigInt.asUintN(128, BigInt(event.params.productUuid));
    const id = toProductId(event.chainId, tokenId);
    const existing = await context.Product.get(id);
    const isNew = !existing;

    context.Product.set({
        id,
        chainId: event.chainId,
        entity: String(event.params.entity).toLowerCase(),
        productUuid,
        tokenId,
        metadataUri: event.params.metadataUri,
        name: event.params.name || undefined,
        kind: existing?.kind ?? 0,
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
    });

    if (isNew) {
        await recordProductRegistered(context, event.chainId, event.block.timestamp);
    }
});

Product.ProductTransferred.handler(async ({ event, context }) => {
    const tokenId = BigInt.asUintN(128, BigInt(event.params.productUuid));
    const id = toProductId(event.chainId, tokenId);

    const existing = await context.Product.get(id);
    if (!existing) {
        return;
    }

    context.Product.set({
        ...existing,
        entity: String(event.params.toEntity).toLowerCase(),
    });
});

Product.ProductMetadataUpdated.handler(async ({ event, context }) => {
    const tokenId = BigInt.asUintN(128, BigInt(event.params.productUuid));
    const id = toProductId(event.chainId, tokenId);

    const existing = await context.Product.get(id);
    if (!existing) {
        return;
    }

    context.Product.set({
        ...existing,
        metadataUri: event.params.metadataUri,
        name: event.params.name || existing.name,
    });
});

Product.ProductKindSet.handler(async ({ event, context }) => {
    const tokenId = BigInt.asUintN(128, BigInt(event.params.productUuid));
    const id = toProductId(event.chainId, tokenId);

    const existing = await context.Product.get(id);
    if (!existing) {
        return;
    }

    context.Product.set({
        ...existing,
        kind: Number(event.params.kind),
    });
});
