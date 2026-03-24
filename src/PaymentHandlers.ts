import { PaymentProcessor, SupplyChainToken } from "generated";

PaymentProcessor.PaymentCollected.handler(async ({ event, context }) => {
    const id = `${event.chainId}-${event.transaction.hash}-${event.logIndex}`;

    context.PaymentCollection.set({
        id,
        chainId: event.chainId,
        payer: String(event.params.payer).toLowerCase(),
        action: Number(event.params.action),
        amount: event.params.amount,
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
    });
});

SupplyChainToken.TokensMinted.handler(async ({ event, context }) => {
    const id = `${event.chainId}-${event.transaction.hash}-${event.logIndex}`;

    context.TokenMint.set({
        id,
        chainId: event.chainId,
        recipient: String(event.params.to).toLowerCase(),
        amount: event.params.amount,
        paymentReference: event.params.paymentReference,
        txHash: event.transaction.hash,
        blockTimestamp: BigInt(event.block.timestamp),
    });
});
