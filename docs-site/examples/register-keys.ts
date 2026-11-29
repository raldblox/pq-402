/**
 * Registers an account's two post-quantum keys on the QoreChain testnet:
 *   1. its ML-DSA-87 key, with proof of possession (signs payments),
 *   2. its ML-KEM-1024 key in the KEM key registry (receives sealed bodies).
 *
 *   QORE_MNEMONIC="..." npx tsx register-keys.ts
 */
import { qorechainTestnet } from "@pq402/scheme-qorechain";
import { fetchMlkemPublicKey } from "@qorechain/qoreseal/network";
import { buildRegisterPqcKeyMsg, fetchPqcStatus, msg, signProofOfPossession } from "@qorechain/sdk";
import { accountFromMnemonic, env, sendNative, testnet } from "./account.js";

const account = await accountFromMnemonic(env("QORE_MNEMONIC"));
const rest = qorechainTestnet.rest;

// 1. ML-DSA-87. The proof of possession shows the chain you hold the secret key.
const status = await fetchPqcStatus({ rest, address: account.qor });
if (status.registered) {
  console.log("ML-DSA-87 key already registered");
} else {
  const proofOfPossession = signProofOfPossession({
    chainId: testnet.chainId,
    account: account.qor,
    keypair: account.mldsa,
  });
  const register = buildRegisterPqcKeyMsg(account.qor, { pqcKeypair: account.mldsa, proofOfPossession });
  // The first registration is classically signed: the chain has no ML-DSA key to check yet.
  console.log(`ML-DSA-87 key registered: ${await sendNative(account, "classical", [register])}`);
}

// 2. ML-KEM-1024, algorithm 2. Hybrid-signed, so the registered ML-DSA-87 key vouches for it.
const registerKem = msg.pqc.registerKemKey({
  sender: account.qor,
  algorithmId: 2,
  publicKey: account.seal.mlkemPublicKey,
});
console.log(`ML-KEM-1024 key registered: ${await sendNative(account, "hybrid", [registerKem])}`);

// Check: the registry now returns this account's key.
const onChain = await fetchMlkemPublicKey({ rest, address: account.qor });
console.log(`registry matches: ${Buffer.from(onChain).equals(Buffer.from(account.seal.mlkemPublicKey))}`);
