/**
 * The pq-erc20 escrow: deposit fUSD once, pay many calls from it, take the
 * rest back. A withdrawal is an ML-DSA-87 signed request, then a delay, then
 * the payout, so a stolen classical key cannot empty the deposit.
 *
 *   PAYER_MNEMONIC="..." ESCROW_ADDRESS=0x... npx tsx escrow.ts deposit 1
 *   PAYER_MNEMONIC="..." ESCROW_ADDRESS=0x... npx tsx escrow.ts withdraw
 *
 * Open an EVM window scoped to the escrow and fUSD first (window.ts).
 */
import { TESTNET_FUSD, mldsaSign, toHex, withdrawalMessage, type Hex } from "@pq402/core";
import { erc20Abi, pq402EscrowAbi, qorechainTestnet, viemChainOf } from "@pq402/scheme-qorechain";
import { createPublicClient, createWalletClient, http, parseUnits } from "viem";
import { accountFromMnemonic, env } from "./account.js";

const payer = await accountFromMnemonic(env("PAYER_MNEMONIC"));
const escrow = env("ESCROW_ADDRESS") as Hex;
const chain = viemChainOf(qorechainTestnet);
const reader = createPublicClient({ chain, transport: http() });
const wallet = createWalletClient({ account: payer.evm, chain, transport: http() });
const fees = { maxFeePerGas: 150_000_000_000n, maxPriorityFeePerGas: 1_000_000_000n };

async function confirm(label: string, hash: Hex) {
  const receipt = await reader.waitForTransactionReceipt({ hash });
  console.log(`${label}: ${hash} (${receipt.status})`);
  if (receipt.status !== "success") throw new Error(`${label} reverted`);
}

if (process.argv[2] === "deposit") {
  const amount = parseUnits(process.argv[3] ?? "1", TESTNET_FUSD.decimals);
  // Approve exactly the deposit, never an unlimited amount.
  await confirm(
    "approve",
    await wallet.writeContract({
      address: TESTNET_FUSD.address,
      abi: erc20Abi,
      functionName: "approve",
      args: [escrow, amount],
      gas: 70_000n,
      ...fees,
    }),
  );
  await confirm(
    "deposit",
    await wallet.writeContract({
      address: escrow,
      abi: pq402EscrowAbi,
      functionName: "deposit",
      args: [amount],
      gas: 130_000n,
      ...fees,
    }),
  );
}

if (process.argv[2] === "withdraw") {
  const left = await reader.readContract({
    address: escrow,
    abi: pq402EscrowAbi,
    functionName: "balanceOf",
    args: [payer.address],
  });
  // The request is signed with ML-DSA-87; the escrow checks it with the pqcVerify precompile.
  const nonce = toHex(crypto.getRandomValues(new Uint8Array(32)));
  const deadline = (await reader.getBlock()).timestamp + 600n;
  const message = withdrawalMessage({
    chainId: BigInt(chain.id),
    escrow,
    payer: payer.address,
    amount: left,
    nonce,
    deadline,
  });
  const signature = toHex(mldsaSign(payer.mldsa.secretKey, message));
  await confirm(
    "request withdrawal",
    await wallet.writeContract({
      address: escrow,
      abi: pq402EscrowAbi,
      functionName: "requestWithdrawal",
      args: [payer.address, left, nonce, deadline, signature],
      gas: 350_000n,
      ...fees,
    }),
  );
  const delay = await reader.readContract({
    address: escrow,
    abi: pq402EscrowAbi,
    functionName: "WITHDRAWAL_DELAY",
  });
  console.log(`waiting ${delay} s for the withdrawal delay`);
  await new Promise((resolve) => setTimeout(resolve, (Number(delay) + 15) * 1000));
  await confirm(
    "withdraw",
    await wallet.writeContract({
      address: escrow,
      abi: pq402EscrowAbi,
      functionName: "withdraw",
      args: [payer.address],
      gas: 130_000n,
      ...fees,
    }),
  );
}
