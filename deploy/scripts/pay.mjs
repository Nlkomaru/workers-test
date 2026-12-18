// Pay for one x402-gated request and print the result.
// Usage: bun scripts/pay.mjs [url]   (default: a local `cf dev` /dice URL)
// The payer key comes from X402_PAYER_PRIVATE_KEY in .env.local (see .env.schema).
// It only pays on X402_NETWORK, so a testnet setup never pays on mainnet.
import "varlock/auto-load";
import { ExactEvmScheme } from "@x402/evm";
import { decodePaymentResponseHeader, wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ENV } from "varlock/env";
import { privateKeyToAccount } from "viem/accounts";

const EXPLORERS = {
  "eip155:84532": "https://sepolia.basescan.org/tx/",
  "eip155:8453": "https://basescan.org/tx/",
};

const url = process.argv[2] ?? "http://localhost:8787/lang/zig/dice";
if (!ENV.X402_PAYER_PRIVATE_KEY) throw new Error("Set X402_PAYER_PRIVATE_KEY in .env.local");

const account = privateKeyToAccount(ENV.X402_PAYER_PRIVATE_KEY);
const pay = wrapFetchWithPaymentFromConfig(fetch, {
  schemes: [{ network: ENV.X402_NETWORK, client: new ExactEvmScheme(account) }],
});

console.log(`payer: ${account.address}`);
console.log(`GET ${url}`);
const res = await pay(url);
console.log(`status: ${res.status}`);
console.log(`body: ${await res.text()}`);

const header = res.headers.get("PAYMENT-RESPONSE");
if (header) {
  const settlement = decodePaymentResponseHeader(header);
  console.log("settlement:", settlement);
  if (settlement.transaction) console.log(`tx: ${EXPLORERS[settlement.network] ?? ""}${settlement.transaction}`);
}
