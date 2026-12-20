import assert from "assert";
import { TestHelpers } from "generated";

const { MockDb, Product, Production, Addresses } = TestHelpers;

const CHAIN = 84532;
const entity = Addresses.mockAddresses[1];
const b16 = (n: number) => "0x" + n.toString(16).padStart(32, "0");
const uuid = (n: number) => {
    const h = n.toString(16).padStart(32, "0");
    return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
};
const lotId = (product: number, lot: number) => (BigInt(product) << 128n) | BigInt(lot);
const block = (timestamp: number, logIndex = 0) => ({
    chainId: CHAIN,
    block: { number: timestamp, timestamp },
    transaction: { hash: `0xtx${timestamp}` },
    logIndex,
});

async function mintRaw(mockDb: any, product: number, lot: number, quantity: bigint, timestamp: number) {
    const event = Production.ProductionExecuted.createMockEvent({
        batchTokenId: lotId(product, lot),
        producer: entity,
        productionUuid: b16(lot),
        productUuid: b16(product),
        quantity,
        inputTokenIds: [],
        inputAmounts: [],
        metadataUri: "ipfs://raw",
        expirationDate: 0n,
        mockEventData: block(timestamp),
    });
    return Production.ProductionExecuted.processEvent({ event, mockDb });
}

async function run(
    mockDb: any,
    runN: number,
    inputs: [bigint, bigint, boolean, string][],
    outputs: { product: number; lot: number; quantity: bigint }[],
    timestamp: number,
) {
    let db = await Production.RunExecuted.processEvent({
        event: Production.RunExecuted.createMockEvent({
            runUuid: b16(runN),
            producer: entity,
            inputs,
            outputCount: BigInt(outputs.length),
            mockEventData: block(timestamp, 0),
        }),
        mockDb,
    });
    for (let i = 0; i < outputs.length; i++) {
        const o = outputs[i];
        db = await Production.RunOutputMinted.processEvent({
            event: Production.RunOutputMinted.createMockEvent({
                runUuid: b16(runN),
                batchTokenId: lotId(o.product, o.lot),
                producer: entity,
                productionUuid: b16(o.lot),
                productUuid: b16(o.product),
                quantity: o.quantity,
                metadataUri: "ipfs://out",
                expirationDate: 0n,
                mockEventData: block(timestamp, i + 1),
            }),
            mockDb: db,
        });
    }
    return db;
}

describe("Production runs", () => {
    it("indexes every output of a run with the run's consumed and used inputs", async () => {
        let db = MockDb.createMockDb();
        db = await mintRaw(db, 1, 100, 1000n, 10); // cherries
        db = await mintRaw(db, 9, 900, 1n, 11); // machine (asset)
        const cherries = lotId(1, 100);
        const machine = lotId(9, 900);

        db = await run(
            db,
            7,
            [
                [cherries, 1000n, true, b16(55)],
                [machine, 1n, false, b16(0)],
            ],
            [
                { product: 2, lot: 200, quantity: 600n },
                { product: 3, lot: 300, quantity: 300n },
            ],
            20,
        );

        const runRow = db.entities.ProductionRun.get(`${CHAIN}-${uuid(7)}`);
        assert.ok(runRow);
        assert.equal(runRow.outputCount, 2);
        assert.equal(runRow.consumedTokenIds, JSON.stringify([cherries.toString()]));
        assert.equal(runRow.usedTokenIds, JSON.stringify([machine.toString()]));
        assert.equal(runRow.inputIngredientUuids, JSON.stringify([uuid(55)]));

        for (const [product, lot, qty] of [
            [2, 200, 600n],
            [3, 300, 300n],
        ] as const) {
            const batch = db.entities.ProductionBatch.get(`${CHAIN}-${lotId(product, lot)}`);
            assert.ok(batch, `output ${lot} indexed`);
            assert.equal(batch.runUuid, uuid(7));
            assert.equal(batch.quantity, qty);
            assert.equal(batch.inputTokenIds, JSON.stringify([cherries.toString()]));
            assert.equal(batch.inputCount, 1);
            assert.equal(batch.usedTokenIds, JSON.stringify([machine.toString()]));
            assert.equal(batch.productUuid, uuid(product));
        }

        const stats = db.entities.GlobalStats.get(`${CHAIN}`);
        assert.equal(stats?.productionCount, 4, "2 raw lots + 2 run outputs");
    });

    it("counts how often a lot was used and records each use", async () => {
        let db = MockDb.createMockDb();
        db = await mintRaw(db, 9, 900, 1n, 10);
        const machine = lotId(9, 900);
        db = await run(db, 1, [[machine, 1n, false, b16(0)]], [{ product: 2, lot: 201, quantity: 5n }], 20);
        db = await run(db, 2, [[machine, 1n, false, b16(0)]], [{ product: 2, lot: 202, quantity: 5n }], 30);

        const lot = db.entities.ProductionBatch.get(`${CHAIN}-${machine}`);
        assert.equal(lot?.useCount, 2);
        assert.equal(lot?.usedAmount, 2n);
        assert.equal(lot?.lastUsedAt, 30n);
        assert.ok(db.entities.LotUse.get(`${CHAIN}-${uuid(1)}-0`));
        assert.ok(db.entities.LotUse.get(`${CHAIN}-${uuid(2)}-0`));
    });

    it("records burns with their reason and keeps a running total on the lot", async () => {
        let db = MockDb.createMockDb();
        db = await mintRaw(db, 1, 100, 100n, 10);
        const lot = lotId(1, 100);
        db = await Production.LotsBurned.processEvent({
            event: Production.LotsBurned.createMockEvent({
                entity,
                tokenIds: [lot],
                amounts: [40n],
                reason: 5n,
                note: "market sale",
                mockEventData: block(20, 3),
            }),
            mockDb: db,
        });
        const burn = db.entities.LotBurn.get(`${CHAIN}-0xtx20-3-0`);
        assert.equal(burn?.reason, 5);
        assert.equal(burn?.amount, 40n);
        assert.equal(burn?.note, "market sale");
        assert.equal(db.entities.ProductionBatch.get(`${CHAIN}-${lot}`)?.burnedAmount, 40n);
    });
});

describe("Product kind", () => {
    it("defaults to Goods and follows ProductKindSet", async () => {
        let db = MockDb.createMockDb();
        db = await Product.ProductRegistered.processEvent({
            event: Product.ProductRegistered.createMockEvent({
                entity,
                productUuid: b16(9),
                name: "Roaster",
                metadataUri: "ipfs://p",
                mockEventData: block(10),
            }),
            mockDb: db,
        });
        assert.equal(db.entities.Product.get(`${CHAIN}-9`)?.kind, 0);
        db = await Product.ProductKindSet.processEvent({
            event: Product.ProductKindSet.createMockEvent({
                entity,
                productUuid: b16(9),
                kind: 1n,
                mockEventData: block(20),
            }),
            mockDb: db,
        });
        assert.equal(db.entities.Product.get(`${CHAIN}-9`)?.kind, 1);
    });
});
