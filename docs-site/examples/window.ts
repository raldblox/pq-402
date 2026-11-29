/**
 * Opens an EVM window: QoreChain's permission for an account to send EVM
 * transactions for a while. This one is scoped to the escrow and fUSD, capped
 * at ten transactions, and closed again when you are done.
 *
 *   QORE_MNEMONIC="..." ESCROW_ADDRESS=0x... npx tsx window.ts open
 *   QORE_MNEMONIC="..." npx tsx window.ts close
 */
import { TESTNET_FUSD } from "@pq402/core";
import { evmWindowCost } from "@qorechain/evm";
import { closeEvmWindowMsg, openEvmWindowMsg } from "@qorechain/sdk";
import { accountFromMnemonic, env, sendNative } from "./account.js";

const account = await accountFromMnemonic(env("QORE_MNEMONIC"));

if (process.argv[2] === "close") {
  console.log(`window closed: ${await sendNative(account, "hybrid", [closeEvmWindowMsg(account.qor)])}`);
} else {
  const maxTxs = 10n;
  // Each transaction reserves gas limit x fee cap from the window, so size it for both.
  const perTx = evmWindowCost({ gas: 600_000n, maxFeePerGas: 250_000_000_000n });
  const open = openEvmWindowMsg({
    sender: account.qor,
    blocks: 2_000n,
    maxTxs,
    maxValue: perTx * maxTxs,
    allowedTargets: [env("ESCROW_ADDRESS"), TESTNET_FUSD.address],
  });
  console.log(`window opened: ${await sendNative(account, "hybrid", [open])}`);
}
