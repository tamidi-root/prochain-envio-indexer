//-- Explorer statistics. The hosted indexer has no _aggregate queries, so every counter the
//-- explorer shows is maintained here, at write time, by the event handlers.

import type { handlerContext as HandlerContext } from "generated";

const SECONDS_PER_DAY = 86400;

/** UTC calendar day number (days since unix epoch) for a block timestamp in seconds. */
export function toDay(blockTimestamp: number | bigint): number {
    return Math.floor(Number(blockTimestamp) / SECONDS_PER_DAY);
}

export function toGlobalStatsId(chainId: number): string {
    return `${chainId}`;
}

export function toDailyStatsId(chainId: number, day: number): string {
    return `${chainId}-${day}`;
}

export function toEntityStatsId(chainId: number, entity: string): string {
    return `${chainId}-${entity.toLowerCase()}`;
}

export function toProductStatsId(chainId: number, productUuid: string): string {
    return `${chainId}-${productUuid}`;
}

export function toDailyEntityStatsId(chainId: number, day: number, entity: string): string {
    return `${chainId}-${day}-${entity.toLowerCase()}`;
}

export function toDailyProductStatsId(chainId: number, day: number, productUuid: string): string {
    return `${chainId}-${day}-${productUuid}`;
}

async function loadGlobal(context: HandlerContext, chainId: number) {
    const id = toGlobalStatsId(chainId);
    return (
        (await context.GlobalStats.get(id)) ?? {
            id,
            chainId,
            productionCount: 0,
            unitsProduced: 0n,
            producerCount: 0,
            productCount: 0,
            entityCount: 0,
            lastProductionAt: 0n,
        }
    );
}

async function loadDaily(context: HandlerContext, chainId: number, day: number) {
    const id = toDailyStatsId(chainId, day);
    return (
        (await context.DailyStats.get(id)) ?? {
            id,
            chainId,
            day,
            dayStart: BigInt(day * SECONDS_PER_DAY),
            productionCount: 0,
            unitsProduced: 0n,
            activeProducers: 0,
            newProducts: 0,
            newEntities: 0,
        }
    );
}

/** Called once per new ProductionBatch. */
export async function recordProduction(
    context: HandlerContext,
    params: { chainId: number; entity: string; productUuid: string; quantity: bigint; blockTimestamp: number },
): Promise<void> {
    const { chainId, productUuid, quantity } = params;
    const entity = params.entity.toLowerCase();
    const ts = BigInt(params.blockTimestamp);
    const day = toDay(params.blockTimestamp);

    const entityStatsId = toEntityStatsId(chainId, entity);
    const productStatsId = toProductStatsId(chainId, productUuid);
    const dailyEntityId = toDailyEntityStatsId(chainId, day, entity);
    const dailyProductId = toDailyProductStatsId(chainId, day, productUuid);

    const [global, daily, entityStats, productStats, dailyEntity, dailyProduct] = await Promise.all([
        loadGlobal(context, chainId),
        loadDaily(context, chainId, day),
        context.EntityStats.get(entityStatsId),
        context.ProductStats.get(productStatsId),
        context.DailyEntityStats.get(dailyEntityId),
        context.DailyProductStats.get(dailyProductId),
    ]);

    context.GlobalStats.set({
        ...global,
        productionCount: global.productionCount + 1,
        unitsProduced: global.unitsProduced + quantity,
        producerCount: global.producerCount + (entityStats ? 0 : 1),
        lastProductionAt: ts > global.lastProductionAt ? ts : global.lastProductionAt,
    });

    context.DailyStats.set({
        ...daily,
        productionCount: daily.productionCount + 1,
        unitsProduced: daily.unitsProduced + quantity,
        activeProducers: daily.activeProducers + (dailyEntity ? 0 : 1),
    });

    context.EntityStats.set({
        id: entityStatsId,
        chainId,
        entity,
        productionCount: (entityStats?.productionCount ?? 0) + 1,
        unitsProduced: (entityStats?.unitsProduced ?? 0n) + quantity,
        firstProductionAt: entityStats?.firstProductionAt ?? ts,
        lastProductionAt: entityStats && entityStats.lastProductionAt > ts ? entityStats.lastProductionAt : ts,
    });

    context.ProductStats.set({
        id: productStatsId,
        chainId,
        productUuid,
        productionCount: (productStats?.productionCount ?? 0) + 1,
        unitsProduced: (productStats?.unitsProduced ?? 0n) + quantity,
        lastProductionAt: productStats && productStats.lastProductionAt > ts ? productStats.lastProductionAt : ts,
    });

    context.DailyEntityStats.set({
        id: dailyEntityId,
        chainId,
        day,
        entity,
        productionCount: (dailyEntity?.productionCount ?? 0) + 1,
        unitsProduced: (dailyEntity?.unitsProduced ?? 0n) + quantity,
    });

    context.DailyProductStats.set({
        id: dailyProductId,
        chainId,
        day,
        productUuid,
        productionCount: (dailyProduct?.productionCount ?? 0) + 1,
        unitsProduced: (dailyProduct?.unitsProduced ?? 0n) + quantity,
    });
}

/** Called once per newly registered product. */
export async function recordProductRegistered(context: HandlerContext, chainId: number, blockTimestamp: number): Promise<void> {
    const [global, daily] = await Promise.all([loadGlobal(context, chainId), loadDaily(context, chainId, toDay(blockTimestamp))]);
    context.GlobalStats.set({ ...global, productCount: global.productCount + 1 });
    context.DailyStats.set({ ...daily, newProducts: daily.newProducts + 1 });
}

/** Called once per newly registered entity. */
export async function recordEntityRegistered(context: HandlerContext, chainId: number, blockTimestamp: number): Promise<void> {
    const [global, daily] = await Promise.all([loadGlobal(context, chainId), loadDaily(context, chainId, toDay(blockTimestamp))]);
    context.GlobalStats.set({ ...global, entityCount: global.entityCount + 1 });
    context.DailyStats.set({ ...daily, newEntities: daily.newEntities + 1 });
}
