/**
 * Convert a bytes16 hex string (from Solidity event) to a UUID v4 string.
 * Input: "0x550e8400e29b41d4a716446655440000" (34 chars with 0x prefix)
 * Output: "550e8400-e29b-41d4-a716-446655440000"
 */
export function bytes16ToUuid(bytes: string): string {
    const hex = bytes.startsWith("0x") ? bytes.slice(2) : bytes;
    const uuid = hex.padStart(32, "0");
    return `${uuid.slice(0, 8)}-${uuid.slice(8, 12)}-${uuid.slice(12, 16)}-${uuid.slice(16, 20)}-${uuid.slice(20, 32)}`;
}

/**
 * Convert a uint128 token ID (BigInt) back to a UUID v4 string.
 * This is the reverse of uuidToUint256: BigInt → hex → UUID format.
 */
export function uint128ToUuid(tokenId: bigint): string {
    const hex = tokenId.toString(16).padStart(32, "0");
    return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

/**
 * Serialize a BigInt array to a JSON string for storage.
 * Envio GraphQL schema doesn't support array fields, so we serialize.
 */
export function bigintArrayToJson(arr: readonly bigint[]): string {
    return JSON.stringify(arr.map((v) => v.toString()));
}

/**
 * Serialize a string array to a JSON string for storage.
 */
export function stringArrayToJson(arr: readonly string[]): string {
    return JSON.stringify(arr);
}

/**
 * Convert an array of bytes16 values to a JSON array of UUID strings.
 */
export function bytes16ArrayToUuidJson(arr: readonly string[]): string {
    return JSON.stringify(arr.map((b) => bytes16ToUuid(b)));
}

/**
 * Composite ID helpers for multichain indexing.
 */
export function toEntityId(entityAddress: string): string {
    return entityAddress.toLowerCase();
}

export function toProductId(chainId: number, tokenId: bigint): string {
    return `${chainId}-${tokenId.toString()}`;
}

export function toProductionBatchId(chainId: number, batchTokenId: bigint): string {
    return `${chainId}-${batchTokenId.toString()}`;
}

export function toProductionRunId(chainId: number, runUuid: string): string {
    return `${chainId}-${runUuid}`;
}

export function toOrderId(chainId: number, orderUuid: string): string {
    return `${chainId}-${orderUuid}`;
}

export function toFulfillmentId(chainId: number, fulfillmentId: bigint): string {
    return `${chainId}-${fulfillmentId.toString()}`;
}

export function toTokenBalanceId(chainId: number, entity: string, productUuid: string): string {
    return `${chainId}-${entity.toLowerCase()}-${productUuid}`;
}

/**
 * Extract the product UUID from a composite ERC1155 token ID.
 * Token ID = (productUuid << 128) | productionUuid
 * Upper 128 bits = product UUID.
 */
export function extractProductUuidFromTokenId(tokenId: bigint): string {
    const productPart = tokenId >> 128n;
    return uint128ToUuid(productPart);
}
