/**
 * A payment gate for the QoreChain testnet: which routes cost what, who gets
 * paid, and the keys the server seals and signs with. The three server files
 * (Node http, Express, Hono) all use it.
 */
import type { Hex } from "@pq402/core";
import {
  EvmChainReader,
  EvmSettler,
  PqErc20Facilitator,
  PqPerennialFacilitator,
  qorechainTestnet,
  viemChainOf,
} from "@pq402/scheme-qorechain";
import { PaymentGate, type Handler } from "@pq402/server";
import { x402Facilitator } from "@x402/core/facilitator";
import { createPublicClient, createWalletClient, http, type PublicClient } from "viem";
import { accountFromMnemonic, env } from "./account.js";

const gateway = await accountFromMnemonic(env("GATEWAY_MNEMONIC"));
const chain = viemChainOf(qorechainTestnet);
const publicClient = createPublicClient({ chain, transport: http() }) as PublicClient;

// Reads keys, balances and positions from the chain.
const reader = new EvmChainReader({ network: qorechainTestnet, publicClient });

// Submits settlements from the gateway's account, which pays the gas.
const settler = new EvmSettler({
  publicClient,
  walletClient: createWalletClient({ account: gateway.evm, chain, transport: http() }),
  maxGas: 600_000n, // refuse to send anything the estimate puts above this
  maxFeePerGas: 250_000_000_000n,
  maxPriorityFeePerGas: 1_000_000_000n,
});

const networks = [qorechainTestnet.network];
const vault = process.env.PERENNIAL_VAULT?.trim() as Hex | undefined;
const facilitator = new x402Facilitator().register(
  qorechainTestnet.network,
  new PqErc20Facilitator({ networks, reader, settler }),
);
if (vault)
  facilitator.register(qorechainTestnet.network, new PqPerennialFacilitator({ networks, reader, settler }));

export const gate = new PaymentGate({
  network: qorechainTestnet,
  escrow: env("ESCROW_ADDRESS") as Hex, // offers pq-erc20
  ...(vault ? { vault } : {}), // also offers pq-perennial (agent budgets)
  facilitator,
  kemKeys: reader, // the payer's ML-KEM-1024 key, to seal the answer
  gateway: { address: gateway.address, mldsaSecretKey: gateway.mldsa.secretKey, sealKeys: gateway.seal },
  routes: {
    "POST /v1/answer": {
      price: "0.002 fUSD",
      payTo: gateway.address,
      description: "One answer",
      requestSealing: "required",
    },
  },
});

/** Your application: it sees the opened request and the payer's address. */
export const handler: Handler = async (req) => {
  if (req.target === "/health") {
    return { status: 200, contentType: "text/plain", body: new TextEncoder().encode("ok") };
  }
  const question = new TextDecoder().decode(req.body);
  return {
    status: 200,
    contentType: "application/json",
    body: new TextEncoder().encode(JSON.stringify({ payer: req.payer, answer: `You asked: ${question}` })),
  };
};
