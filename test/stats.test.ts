import assert from "assert";
import { TestHelpers } from "generated";

const { MockDb, Entity, Product, Production, Addresses } = TestHelpers;

const DAY = 86400;
const day0 = 20000; //-- an arbitrary UTC day number
const t = (day: number, sec = 0) => day * DAY + sec;

const producerA = Addresses.mockAddresses[0];
const producerB = Addresses.mockAddresses[1];
const productX = "0x2222222222222222222222222222222200000000000000000000000000000000";
const productXUuid = "22222222-2222-2222-2222-222222222222";
const productY = "0x3333333333333333333333333333333300000000000000000000000000000000";

let nextToken = 1n;
function production(producer: string, productUuid: string, quantity: bigint, timestamp: number, inputs: bigint[] = []) {
    const batchTokenId = nextToken++;
    return Production.ProductionExecuted.createMockEvent({
        batchTokenId,
        producer,
        productionUuid: `0x${batchTokenId.toString(16).padStart(32, "0")}00000000000000000000000000000000`,
        productUuid,
        quantity,
        inputTokenIds: inputs,
        inputAmounts: inputs.map(() => 1n),
        metadataUri: "",
        expirationDate: 0n,
        mockEventData: { block: { number: timestamp, timestamp }, transaction: { hash: `0x${batchTokenId}` }, logIndex: 0 },
    });
}

async function run(events: ReturnType<typeof production>[]) {
    let db = MockDb.createMockDb();
    for (const event of events) {
        db = await Production.ProductionExecuted.processEvent({ event, mockDb: db });
    }
    return db;
}

describe("Explorer stats", () => {
    it("aggregates productions into global, daily, per-entity and per-product counters", async () => {
        const e1 = production(producerA, productX, 100n, t(day0, 10));
        const e2 = production(producerA, productY, 50n, t(day0, 20), [1n]);
        const e3 = production(producerB, productX, 25n, t(day0 + 1, 30));
        const db = await run([e1, e2, e3]);
        const chainId = e1.chainId;
        const a = producerA.toLowerCase();

        const global = db.entities.GlobalStats.get(`${chainId}`);
        assert.ok(global);
        assert.equal(global.productionCount, 3);
        assert.equal(global.unitsProduced, 175n);
        assert.equal(global.producerCount, 2);
        assert.equal(global.lastProductionAt, BigInt(t(day0 + 1, 30)));

        const d0 = db.entities.DailyStats.get(`${chainId}-${day0}`);
        assert.ok(d0);
        assert.equal(d0.productionCount, 2);
        assert.equal(d0.unitsProduced, 150n);
        assert.equal(d0.activeProducers, 1, "same producer twice in a day counts once");
        assert.equal(d0.dayStart, BigInt(day0 * DAY));
        assert.equal(db.entities.DailyStats.get(`${chainId}-${day0 + 1}`)?.activeProducers, 1);

        const statsA = db.entities.EntityStats.get(`${chainId}-${a}`);
        assert.equal(statsA?.productionCount, 2);
        assert.equal(statsA?.unitsProduced, 150n);
        assert.equal(statsA?.firstProductionAt, BigInt(t(day0, 10)));
        assert.equal(statsA?.lastProductionAt, BigInt(t(day0, 20)));

        const statsX = db.entities.ProductStats.get(`${chainId}-${productXUuid}`);
        assert.equal(statsX?.productionCount, 2);
        assert.equal(statsX?.unitsProduced, 125n);

        assert.equal(db.entities.DailyEntityStats.get(`${chainId}-${day0}-${a}`)?.productionCount, 2);
        assert.equal(db.entities.DailyProductStats.get(`${chainId}-${day0 + 1}-${productXUuid}`)?.unitsProduced, 25n);

        const batch = db.entities.ProductionBatch.get(`${chainId}-${e2.params.batchTokenId}`);
        assert.equal(batch?.inputCount, 1);
    });

    it("does not double-count a batch whose event is processed twice", async () => {
        const e = production(producerA, productX, 10n, t(day0));
        const db = await run([e, e]);
        assert.equal(db.entities.GlobalStats.get(`${e.chainId}`)?.productionCount, 1);
        assert.equal(db.entities.GlobalStats.get(`${e.chainId}`)?.unitsProduced, 10n);
    });

    it("counts registered products and entities, globally and per day", async () => {
        let db = MockDb.createMockDb();
        const reg = Product.ProductRegistered.createMockEvent({
            entity: producerA,
            productUuid: productX,
            name: "Flour",
            metadataUri: "ipfs://x",
            mockEventData: { block: { number: 1, timestamp: t(day0, 5) }, transaction: { hash: "0xp" }, logIndex: 0 },
        });
        db = await Product.ProductRegistered.processEvent({ event: reg, mockDb: db });
        db = await Product.ProductRegistered.processEvent({ event: reg, mockDb: db });

        const ent = Entity.EntityRegistered.createMockEvent({
            owner: producerB,
            entity: producerA,
            name: "Mill",
            metadataUri: "ipfs://e",
            mockEventData: { block: { number: 2, timestamp: t(day0, 6) }, transaction: { hash: "0xe" }, logIndex: 0 },
        });
        db = await Entity.EntityRegistered.processEvent({ event: ent, mockDb: db });

        const global = db.entities.GlobalStats.get(`${reg.chainId}`);
        assert.equal(global?.productCount, 1, "re-registering the same product is not a new product");
        assert.equal(global?.entityCount, 1);
        const daily = db.entities.DailyStats.get(`${reg.chainId}-${day0}`);
        assert.equal(daily?.newProducts, 1);
        assert.equal(daily?.newEntities, 1);
        assert.equal(daily?.productionCount, 0);
    });
});
