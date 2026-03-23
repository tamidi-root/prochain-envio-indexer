import assert from "assert";
import { TestHelpers } from "generated";

const { MockDb, Entity, Product, Production, Addresses } = TestHelpers;

describe("Entity Handlers", () => {
    const ownerAddress = Addresses.mockAddresses[0];
    const entityAddress = Addresses.mockAddresses[1];

    describe("EntityRegistered", () => {
        it("should create Entity with correct data", async () => {
            const mockDb = MockDb.createMockDb();

            const mockEvent = Entity.EntityRegistered.createMockEvent({
                owner: ownerAddress,
                entity: entityAddress,
                name: "Flour Mill Co",
                metadataUri: "ipfs://QmTest123",
                mockEventData: {
                    block: { number: 1000, timestamp: 1000000 },
                    transaction: { hash: "0xabc123" },
                    logIndex: 0,
                },
            });

            const result = await Entity.EntityRegistered.processEvent({
                event: mockEvent,
                mockDb,
            });

            const entity = result.entities.Entity.get(entityAddress.toLowerCase());
            assert.ok(entity, "Entity should be created");
            assert.equal(entity.owner, ownerAddress.toLowerCase());
            assert.equal(entity.name, "Flour Mill Co");
            assert.equal(entity.metadataUri, "ipfs://QmTest123");
            assert.equal(entity.txHash, "0xabc123");
            assert.equal(entity.blockTimestamp, 1000000n);
            assert.equal(entity.blockNumber, 1000n);
        });
    });

    describe("EntityMetadataUpdated", () => {
        it("should update existing Entity metadata and name", async () => {
            const mockDb = MockDb.createMockDb();

            //-- First register
            const registerEvent = Entity.EntityRegistered.createMockEvent({
                owner: ownerAddress,
                entity: entityAddress,
                name: "Old Name",
                metadataUri: "ipfs://QmOld",
                mockEventData: {
                    block: { number: 1000, timestamp: 1000000 },
                    transaction: { hash: "0xreg" },
                    logIndex: 0,
                },
            });

            const dbAfterRegister = await Entity.EntityRegistered.processEvent({
                event: registerEvent,
                mockDb,
            });

            //-- Then update
            const updateEvent = Entity.EntityMetadataUpdated.createMockEvent({
                entity: entityAddress,
                name: "New Name",
                metadataUri: "ipfs://QmNew",
                mockEventData: {
                    block: { number: 2000, timestamp: 2000000 },
                    transaction: { hash: "0xupd" },
                    logIndex: 0,
                },
            });

            const result = await Entity.EntityMetadataUpdated.processEvent({
                event: updateEvent,
                mockDb: dbAfterRegister,
            });

            const entity = result.entities.Entity.get(entityAddress.toLowerCase());
            assert.ok(entity, "Entity should still exist");
            assert.equal(entity.name, "New Name");
            assert.equal(entity.metadataUri, "ipfs://QmNew");
            //-- Original fields should be preserved
            assert.equal(entity.owner, ownerAddress.toLowerCase());
            //-- Block info and txHash should be updated to the new event
            assert.equal(entity.txHash, "0xupd");
            assert.equal(entity.blockTimestamp, 2000000n);
            assert.equal(entity.blockNumber, 2000n);
        });
    });
});

describe("Product Handlers", () => {
    const entityAddress = Addresses.mockAddresses[0];
    // A mock bytes16 product UUID (as bytes32 hex, zero-padded right)
    const productUuidBytes32 = "0x550e8400e29b41d4a71644665544000000000000000000000000000000000000";
    // The handler uses BigInt.asUintN(128, ...) to get the lower 128 bits as tokenId
    const productTokenId = BigInt.asUintN(128, BigInt(productUuidBytes32));

    describe("ProductRegistered", () => {
        it("should create Product with UUID conversion", async () => {
            const mockDb = MockDb.createMockDb();

            const mockEvent = Product.ProductRegistered.createMockEvent({
                entity: entityAddress,
                productUuid: productUuidBytes32,
                name: "Organic Flour",
                metadataUri: "ipfs://QmProduct123",
                mockEventData: {
                    block: { number: 3000, timestamp: 3000000 },
                    transaction: { hash: "0xprod1" },
                    logIndex: 0,
                },
            });

            const result = await Product.ProductRegistered.processEvent({
                event: mockEvent,
                mockDb,
            });

            const productId = `${mockEvent.chainId}-${productTokenId.toString()}`;
            const product = result.entities.Product.get(productId);

            assert.ok(product, "Product should be created");
            assert.equal(product.entity, entityAddress.toLowerCase());
            assert.equal(product.productUuid, "550e8400-e29b-41d4-a716-446655440000");
            assert.equal(product.name, "Organic Flour");
            assert.equal(product.metadataUri, "ipfs://QmProduct123");
            assert.equal(product.txHash, "0xprod1");
        });
    });

    describe("ProductMetadataUpdated", () => {
        it("should update existing Product metadata", async () => {
            const mockDb = MockDb.createMockDb();

            //-- Register first
            const regEvent = Product.ProductRegistered.createMockEvent({
                entity: entityAddress,
                productUuid: productUuidBytes32,
                name: "Old Flour",
                metadataUri: "ipfs://QmOld",
                mockEventData: {
                    block: { number: 3000, timestamp: 3000000 },
                    transaction: { hash: "0xreg" },
                    logIndex: 0,
                },
            });

            const dbAfterReg = await Product.ProductRegistered.processEvent({
                event: regEvent,
                mockDb,
            });

            //-- Update
            const updateEvent = Product.ProductMetadataUpdated.createMockEvent({
                entity: entityAddress,
                productUuid: productUuidBytes32,
                name: "Premium Flour",
                metadataUri: "ipfs://QmNew",
                mockEventData: {
                    block: { number: 4000, timestamp: 4000000 },
                    transaction: { hash: "0xupd" },
                    logIndex: 0,
                },
            });

            const result = await Product.ProductMetadataUpdated.processEvent({
                event: updateEvent,
                mockDb: dbAfterReg,
            });

            const productId = `${updateEvent.chainId}-${productTokenId.toString()}`;
            const product = result.entities.Product.get(productId);

            assert.ok(product, "Product should still exist");
            assert.equal(product.name, "Premium Flour");
            assert.equal(product.metadataUri, "ipfs://QmNew");
        });
    });
});

describe("Production Handlers", () => {
    const producerAddress = Addresses.mockAddresses[0];
    const consumerAddress = Addresses.mockAddresses[1];
    const supplierAddress = Addresses.mockAddresses[2];

    // bytes16 values for orderUuid (as bytes32 hex with zero-padding)
    const orderUuidBytes = "0x4444444444444444444444444444444400000000000000000000000000000000";
    const orderUuidString = "44444444-4444-4444-4444-444444444444";
    const orderUuidBytes2 = "0x6666666666666666666666666666666600000000000000000000000000000000";
    const orderUuidString2 = "66666666-6666-6666-6666-666666666666";

    describe("ProductionExecuted", () => {
        it("should create ProductionBatch with correct data", async () => {
            const mockDb = MockDb.createMockDb();

            const mockEvent = Production.ProductionExecuted.createMockEvent({
                batchTokenId: 12345n,
                producer: producerAddress,
                productionUuid: "0x1111111111111111111111111111111100000000000000000000000000000000",
                productUuid: "0x2222222222222222222222222222222200000000000000000000000000000000",
                quantity: 100n,
                inputTokenIds: [1n, 2n],
                inputAmounts: [50n, 30n],
                metadataUri: "ipfs://QmBatch1",
                expirationDate: 0n,
                mockEventData: {
                    block: { number: 5000, timestamp: 5000000 },
                    transaction: { hash: "0xprodexec" },
                    logIndex: 0,
                },
            });

            const result = await Production.ProductionExecuted.processEvent({
                event: mockEvent,
                mockDb,
            });

            const batchId = `${mockEvent.chainId}-12345`;
            const batch = result.entities.ProductionBatch.get(batchId);

            assert.ok(batch, "ProductionBatch should be created");
            assert.equal(batch.entity, producerAddress.toLowerCase());
            assert.equal(batch.productionUuid, "11111111-1111-1111-1111-111111111111");
            assert.equal(batch.productUuid, "22222222-2222-2222-2222-222222222222");
            assert.equal(batch.quantity, 100n);
            assert.equal(batch.batchTokenId, 12345n);
            assert.equal(batch.metadataUri, "ipfs://QmBatch1");
            assert.equal(batch.inputTokenIds, JSON.stringify(["1", "2"]));
            assert.equal(batch.inputAmounts, JSON.stringify(["50", "30"]));
            assert.equal(batch.inputIngredientUuids, "[]");
        });
    });

    describe("ProductionIngredients", () => {
        it("should update ProductionBatch with ingredient UUIDs", async () => {
            const mockDb = MockDb.createMockDb();

            //-- First create the batch
            const execEvent = Production.ProductionExecuted.createMockEvent({
                batchTokenId: 12345n,
                producer: producerAddress,
                productionUuid: "0x1111111111111111111111111111111100000000000000000000000000000000",
                productUuid: "0x2222222222222222222222222222222200000000000000000000000000000000",
                quantity: 100n,
                inputTokenIds: [1n],
                inputAmounts: [50n],
                metadataUri: "ipfs://QmBatch1",
                expirationDate: 0n,
                mockEventData: {
                    block: { number: 5000, timestamp: 5000000 },
                    transaction: { hash: "0xprodexec" },
                    logIndex: 0,
                },
            });

            const dbAfterExec = await Production.ProductionExecuted.processEvent({
                event: execEvent,
                mockDb,
            });

            //-- Then add ingredients
            const ingredEvent = Production.ProductionIngredients.createMockEvent({
                batchTokenId: 12345n,
                inputIngredientUuids: ["0x3333333333333333333333333333333300000000000000000000000000000000"],
                mockEventData: {
                    block: { number: 5000, timestamp: 5000000 },
                    logIndex: 1,
                },
            });

            const result = await Production.ProductionIngredients.processEvent({
                event: ingredEvent,
                mockDb: dbAfterExec,
            });

            const batchId = `${ingredEvent.chainId}-12345`;
            const batch = result.entities.ProductionBatch.get(batchId);

            assert.ok(batch, "ProductionBatch should still exist");
            assert.equal(
                batch.inputIngredientUuids,
                JSON.stringify(["33333333-3333-3333-3333-333333333333"]),
            );
        });
    });

    describe("Order lifecycle", () => {
        it("should create and cancel an order", async () => {
            const mockDb = MockDb.createMockDb();

            //-- Create order
            const createEvent = Production.OrderCreated.createMockEvent({
                orderUuid: orderUuidBytes,
                consumer: consumerAddress,
                supplier: supplierAddress,
                productUuids: ["0x5555555555555555555555555555555500000000000000000000000000000000"],
                quantities: [10n],
                mockEventData: {
                    block: { number: 6000, timestamp: 6000000 },
                    transaction: { hash: "0xorder1" },
                    logIndex: 0,
                },
            });

            const dbAfterCreate = await Production.OrderCreated.processEvent({
                event: createEvent,
                mockDb,
            });

            const orderId = `${createEvent.chainId}-${orderUuidString}`;
            let order = dbAfterCreate.entities.Order.get(orderId);

            assert.ok(order, "Order should be created");
            assert.equal(order.status, "open");
            assert.equal(order.orderUuid, orderUuidString);
            assert.equal(order.consumer, consumerAddress.toLowerCase());
            assert.equal(order.supplier, supplierAddress.toLowerCase());

            //-- Cancel order
            const cancelEvent = Production.OrderCancelled.createMockEvent({
                orderUuid: orderUuidBytes,
                mockEventData: {
                    block: { number: 7000, timestamp: 7000000 },
                    logIndex: 0,
                },
            });

            const dbAfterCancel = await Production.OrderCancelled.processEvent({
                event: cancelEvent,
                mockDb: dbAfterCreate,
            });

            order = dbAfterCancel.entities.Order.get(orderId);
            assert.ok(order);
            assert.equal(order.status, "cancelled");
        });
    });

    describe("Fulfillment lifecycle", () => {
        it("should handle propose → accept flow", async () => {
            const mockDb = MockDb.createMockDb();

            //-- Create order first
            const createEvent = Production.OrderCreated.createMockEvent({
                orderUuid: orderUuidBytes,
                consumer: consumerAddress,
                supplier: supplierAddress,
                productUuids: ["0x5555555555555555555555555555555500000000000000000000000000000000"],
                quantities: [10n],
                mockEventData: {
                    block: { number: 6000, timestamp: 6000000 },
                    transaction: { hash: "0xorder1" },
                    logIndex: 0,
                },
            });

            let db = await Production.OrderCreated.processEvent({
                event: createEvent,
                mockDb,
            });

            //-- Propose fulfillment
            const proposeEvent = Production.FulfillmentProposed.createMockEvent({
                fulfillmentId: 1n,
                orderUuid: orderUuidBytes,
                supplier: supplierAddress,
                consumer: consumerAddress,
                mockEventData: {
                    block: { number: 8000, timestamp: 8000000 },
                    transaction: { hash: "0xfulfill1" },
                    logIndex: 0,
                },
            });

            db = await Production.FulfillmentProposed.processEvent({
                event: proposeEvent,
                mockDb: db,
            });

            const fulfillmentId = `${proposeEvent.chainId}-1`;
            let fulfillment = db.entities.Fulfillment.get(fulfillmentId);
            assert.ok(fulfillment, "Fulfillment should be created");
            assert.equal(fulfillment.status, "proposed");
            assert.equal(fulfillment.orderUuid, orderUuidString);

            //-- Check order updated to "proposed"
            const orderId = `${proposeEvent.chainId}-${orderUuidString}`;
            let order = db.entities.Order.get(orderId);
            assert.ok(order);
            assert.equal(order.status, "proposed");
            assert.equal(order.activeFulfillmentId, 1n);

            //-- Add batches
            const batchesEvent = Production.FulfillmentBatches.createMockEvent({
                fulfillmentId: 1n,
                batchTokenIds: [100n, 200n],
                batchAmounts: [5n, 5n],
                itemBatchCounts: [1n, 1n],
                mockEventData: {
                    block: { number: 8000, timestamp: 8000000 },
                    logIndex: 1,
                },
            });

            db = await Production.FulfillmentBatches.processEvent({
                event: batchesEvent,
                mockDb: db,
            });

            fulfillment = db.entities.Fulfillment.get(fulfillmentId);
            assert.ok(fulfillment);
            assert.equal(fulfillment.batchTokenIds, JSON.stringify(["100", "200"]));
            assert.equal(fulfillment.batchAmounts, JSON.stringify(["5", "5"]));

            //-- Accept fulfillment
            const acceptEvent = Production.FulfillmentAccepted.createMockEvent({
                fulfillmentId: 1n,
                mockEventData: {
                    block: { number: 9000, timestamp: 9000000 },
                    logIndex: 0,
                },
            });

            db = await Production.FulfillmentAccepted.processEvent({
                event: acceptEvent,
                mockDb: db,
            });

            fulfillment = db.entities.Fulfillment.get(fulfillmentId);
            assert.ok(fulfillment);
            assert.equal(fulfillment.status, "accepted");

            order = db.entities.Order.get(orderId);
            assert.ok(order);
            assert.equal(order.status, "fulfilled");
        });

        it("should handle propose → reject flow", async () => {
            const mockDb = MockDb.createMockDb();

            //-- Create order
            const createEvent = Production.OrderCreated.createMockEvent({
                orderUuid: orderUuidBytes2,
                consumer: consumerAddress,
                supplier: supplierAddress,
                productUuids: ["0x7777777777777777777777777777777700000000000000000000000000000000"],
                quantities: [5n],
                mockEventData: {
                    block: { number: 10000, timestamp: 10000000 },
                    transaction: { hash: "0xorder2" },
                    logIndex: 0,
                },
            });

            let db = await Production.OrderCreated.processEvent({
                event: createEvent,
                mockDb,
            });

            //-- Propose fulfillment
            const proposeEvent = Production.FulfillmentProposed.createMockEvent({
                fulfillmentId: 2n,
                orderUuid: orderUuidBytes2,
                supplier: supplierAddress,
                consumer: consumerAddress,
                mockEventData: {
                    block: { number: 11000, timestamp: 11000000 },
                    transaction: { hash: "0xfulfill2" },
                    logIndex: 0,
                },
            });

            db = await Production.FulfillmentProposed.processEvent({
                event: proposeEvent,
                mockDb: db,
            });

            //-- Reject fulfillment
            const rejectEvent = Production.FulfillmentRejected.createMockEvent({
                fulfillmentId: 2n,
                mockEventData: {
                    block: { number: 12000, timestamp: 12000000 },
                    logIndex: 0,
                },
            });

            db = await Production.FulfillmentRejected.processEvent({
                event: rejectEvent,
                mockDb: db,
            });

            const fulfillmentId = `${rejectEvent.chainId}-2`;
            const fulfillment = db.entities.Fulfillment.get(fulfillmentId);
            assert.ok(fulfillment);
            assert.equal(fulfillment.status, "rejected");

            const orderId = `${rejectEvent.chainId}-${orderUuidString2}`;
            const order = db.entities.Order.get(orderId);
            assert.ok(order);
            assert.equal(order.status, "open");
            assert.equal(order.activeFulfillmentId, undefined);
        });
    });
});
