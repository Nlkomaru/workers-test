// Pay for one x402-gated request and print the result.
// Usage: bun scripts/pay.mjs [url] [network]   (default: a local `cf dev` /dice URL)
// The payer key comes from X402_PAYER_PRIVATE_KEY in .env.local (see .env.schema).
// It pays with an EVM wallet, only on the eip155:* networks in X402_NETWORKS (or
// the one given), so the default development setup never pays on a mainnet.
import "varlock/auto-load";
import { ExactEvmScheme } from "@x402/evm";
import { decodePaymentResponseHeader, wrapFetchWithPaymentFromConfig } from "@x402/fetch";
import { ENV } from "varlock/env";
import { privateKeyToAccount } from "viem/accounts";

const EXPLORERS = {
  "eip155:84532": "https://sepolia.basescan.org/tx/",
  "eip155:8453": "https://basescan.org/tx/",
  "eip155:1329": "https://seitrace.com/tx/",
};

const url = process.argv[2] ?? "http://localhost:8787/lang/zig/dice";
const networks = ENV.X402_NETWORKS.split(",").filter((n) => n.startsWith("eip155:"));
const only = process.argv[3];
if (only && !networks.includes(only)) throw new Error(`${only} is not an EVM network in X402_NETWORKS`);
if (!ENV.X402_PAYER_PRIVATE_KEY) throw new Error("Set X402_PAYER_PRIVATE_KEY in .env.local");

const account = privateKeyToAccount(ENV.X402_PAYER_PRIVATE_KEY);
const pay = wrapFetchWithPaymentFromConfig(fetch, {
  schemes: (only ? [only] : networks).map((network) => ({ network, client: new ExactEvmScheme(account) })),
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
