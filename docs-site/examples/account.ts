/**
 * A QoreChain testnet account from a BIP-39 phrase: its EVM address, its
 * ML-DSA-87 key, its ML-KEM-1024 sealing keys, and a helper that sends native
 * (Cosmos) transactions, which key registration and EVM windows need.
 */
import { StargateClient } from "@cosmjs/stargate";
import type { Hex } from "@pq402/core";
import { deriveSealKeys } from "@qorechain/qoreseal";
import { EthNativeSigner, deriveUnifiedAccount, getNetwork } from "@qorechain/sdk";
import { mnemonicToAccount } from "viem/accounts";

export const testnet = getNetwork("testnet");

export async function accountFromMnemonic(mnemonic: string) {
  const unified = await deriveUnifiedAccount(mnemonic, 0);
  return {
    /** `0x` address: the payer or the gateway in PQ-402 messages. */
    address: mnemonicToAccount(mnemonic).address as Hex,
    /** The same account in bech32 form, for native transactions. */
    qor: unified.cosmos,
    /** ML-DSA-87 key pair: signs payments and receipts. */
    mldsa: unified.pqc,
    /** ML-KEM-1024 key pair: opens what is sealed to this account. */
    seal: deriveSealKeys({ mnemonic }),
    /** Signs EVM transactions (deposits, settlements). */
    evm: mnemonicToAccount(mnemonic),
    unified,
  };
}

export type Account = Awaited<ReturnType<typeof accountFromMnemonic>>;

type Messages = Parameters<EthNativeSigner["sign"]>[0]["messages"];

/** Sends a native transaction; `hybrid` adds the account's ML-DSA-87 signature. */
export async function sendNative(account: Account, mode: "hybrid" | "classical", messages: Messages) {
  const res = await fetch(`${testnet.endpoints.rest}/cosmos/auth/v1beta1/accounts/${account.qor}`);
  if (res.status === 404) throw new Error(`${account.qor} has no QOR yet: use the faucet first`);
  const body = (await res.json()) as { account?: Record<string, unknown> };
  const info = (body.account?.base_account ?? body.account ?? {}) as Record<string, string>;
  const signer = new EthNativeSigner(account.unified, { signMode: mode, rest: testnet.endpoints.rest });
  const rpc = await StargateClient.connect(testnet.endpoints.rpc);
  try {
    const out = await signer.signAndBroadcast(rpc, {
      chainId: testnet.chainId,
      accountNumber: BigInt(info.account_number ?? "0"),
      sequence: BigInt(info.sequence ?? "0"),
      fee: { amount: [{ denom: "uqor", amount: "100000" }], gas: "800000" },
      messages,
    });
    return out.transactionHash;
  } finally {
    rpc.disconnect();
  }
}

export function env(name: string): string {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`set ${name} (see the testnet quickstart)`);
  return value;
}
