import { Entity } from "generated";
import { toEntityId } from "./utils";
import { recordEntityRegistered } from "./StatsHelpers";

Entity.EntityRegistered.handler(async ({ event, context }) => {
    const entityAddress = String(event.params.entity).toLowerCase();
    const id = toEntityId(entityAddress);
    const isNew = !(await context.Entity.get(id));

    context.Entity.set({
        id,
        chainId: event.chainId,
        owner: String(event.params.owner).toLowerCase(),
        metadataUri: event.params.metadataUri,
        peerUrl: event.params.peerUrl,
        name: event.params.name || undefined,
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
        blockNumber: BigInt(event.block.number),
    });

    if (isNew) {
        await recordEntityRegistered(context, event.chainId, event.block.timestamp);
    }
});

Entity.EntityMetadataUpdated.handler(async ({ event, context }) => {
    const entityAddress = String(event.params.entity).toLowerCase();
    const id = toEntityId(entityAddress);

    const existing = await context.Entity.get(id);
    if (!existing) {
        return;
    }

    context.Entity.set({
        ...existing,
        metadataUri: event.params.metadataUri,
        name: event.params.name || existing.name,
        peerUrl: event.params.peerUrl,
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
        blockNumber: BigInt(event.block.number),
    });
});
