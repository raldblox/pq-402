/**
 * Pay for an API call from a script. The fetch this returns answers a 402 by
 * signing a payment with your ML-DSA-87 key, seals the body to the server's
 * registered ML-KEM-1024 key, checks the signed receipt and opens the answer.
 *
 *   PAYER_MNEMONIC="..." npx tsx pay.ts http://localhost:4021/v1/answer
 */
import { createPq402Fetch } from "@pq402/client";
import { EvmChainReader, qorechainTestnet } from "@pq402/scheme-qorechain";
import { accountFromMnemonic, env } from "./account.js";

const payer = await accountFromMnemonic(env("PAYER_MNEMONIC"));

const pay = createPq402Fetch({
  payer: payer.address,
  mldsaSecretKey: payer.mldsa.secretKey,
  sealKeys: payer.seal,
  keys: new EvmChainReader({ network: qorechainTestnet }), // the server's keys come from the chain
  chainId: qorechainTestnet.chainId,
  maxAmount: 10_000n, // refuse any price above 0.01 fUSD
});

const url = process.argv[2] ?? "http://localhost:4021/v1/answer";
const res = await pay(url, {
  method: "POST",
  headers: { "content-type": "text/plain" },
  body: "What is 6 x 7?",
});

console.log(res.status, await res.text());
console.log(`settled in ${res.payment?.settlement.transaction}`);
console.log(`https://explore.qore.network/tx/${res.payment?.settlement.transaction}`);
