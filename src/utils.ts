/**
 * Convert a bytes32 hex string (from Solidity event) to a UUID v4 string.
 * Input: "0x550e8400e29b41d4a71644665544000000000000000000000000000000000000" (66 chars with 0x prefix)
 * Output: "550e8400-e29b-41d4-a716-446655440000"
 * UUID occupies the first 16 bytes (32 hex chars); remaining bytes are ignored.
 */
export function bytes32ToUuid(bytes: string): string {
    const hex = bytes.startsWith("0x") ? bytes.slice(2) : bytes;
    const uuid = hex.slice(0, 32).padStart(32, "0");
    return `${uuid.slice(0, 8)}-${uuid.slice(8, 12)}-${uuid.slice(12, 16)}-${uuid.slice(16, 20)}-${uuid.slice(20, 32)}`;
}

/**
 * Convert a uint256 token ID (BigInt) back to a UUID v4 string.
 * This is the reverse of uuidToUint256: BigInt → hex → UUID format.
 */
export function uint256ToUuid(tokenId: bigint): string {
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
 * Convert an array of bytes32 values to a JSON array of UUID strings.
 */
export function bytes32ArrayToUuidJson(arr: readonly string[]): string {
    return JSON.stringify(arr.map((b) => bytes32ToUuid(b)));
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

export function toOrderId(chainId: number, orderId: bigint): string {
    return `${chainId}-${orderId.toString()}`;
}

export function toFulfillmentId(chainId: number, fulfillmentId: bigint): string {
    return `${chainId}-${fulfillmentId.toString()}`;
}
