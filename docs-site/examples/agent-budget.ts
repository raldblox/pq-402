/**
 * Optional: pay from an on-chain agent budget instead of an escrow. The budget
 * is a position in a Perennial vault: its owner set funds aside, named the
 * agent as beneficiary, and capped how much it may spend per period. The
 * agent signs each payment with its ML-DSA-87 key; the vault's own `spend`
 * checks the signature and the budget.
 *
 *   PAYER_MNEMONIC="..." PERENNIAL_VAULT=0x... PERENNIAL_POSITION=4 npx tsx agent-budget.ts <url>
 */
import { Pq402Error, createPq402Fetch } from "@pq402/client";
import { ErrorCode, type Hex } from "@pq402/core";
import { EvmChainReader, qorechainTestnet } from "@pq402/scheme-qorechain";
import { accountFromMnemonic, env } from "./account.js";

const agent = await accountFromMnemonic(env("PAYER_MNEMONIC"));
const keys = new EvmChainReader({ network: qorechainTestnet });
const vault = env("PERENNIAL_VAULT") as Hex;
const positionId = BigInt(env("PERENNIAL_POSITION"));

// Check the position before paying: the agent must be its beneficiary.
const position = await keys.perennialPosition(vault, positionId);
if (position.beneficiary.toLowerCase() !== agent.address.toLowerCase()) {
  throw new Error("this account is not the position's beneficiary");
}
console.log(`budget left this period: ${position.budgetRemaining} units`);

const pay = createPq402Fetch({
  payer: agent.address,
  mldsaSecretKey: agent.mldsa.secretKey,
  sealKeys: agent.seal,
  keys,
  chainId: qorechainTestnet.chainId,
  maxAmount: 10_000n,
  perennial: { positionId }, // used whenever the server offers pq-perennial
});

try {
  const res = await pay(process.argv[2] ?? "http://localhost:4021/v1/answer", {
    method: "POST",
    headers: { "content-type": "text/plain" },
    body: "What is 6 x 7?",
  });
  console.log(res.status, await res.text(), `scheme ${res.payment?.requirements.scheme}`);
} catch (err) {
  // The client refuses before signing when this period's budget is spent.
  if (err instanceof Pq402Error && err.reason === ErrorCode.BudgetExceeded) {
    console.log("budget used up for this period; try again after it rolls over");
  } else {
    throw err;
  }
}
