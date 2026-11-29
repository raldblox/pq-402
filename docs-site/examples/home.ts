import { createPq402Fetch } from "@pq402/client";
import { EvmChainReader, qorechainTestnet } from "@pq402/scheme-qorechain";
import { deriveSealKeys } from "@qorechain/qoreseal";
import { deriveUnifiedAccount } from "@qorechain/sdk";

const mnemonic = process.env.PAYER_MNEMONIC ?? "";
const account = await deriveUnifiedAccount(mnemonic, 0);
const pay = createPq402Fetch({
  payer: account.evm as `0x${string}`,
  mldsaSecretKey: account.pqc.secretKey, // signs the payment (ML-DSA-87)
  sealKeys: deriveSealKeys({ mnemonic }), // opens the sealed answer (ML-KEM-1024)
  keys: new EvmChainReader({ network: qorechainTestnet }),
  chainId: qorechainTestnet.chainId,
  maxAmount: 10_000n, // at most 0.01 fUSD per call
});
const res = await pay("https://api.example.com/v1/answer", { method: "POST", body: "What is 6 x 7?" });
console.log(await res.text(), res.payment?.settlement.transaction);
