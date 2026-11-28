import crypto from 'node:crypto';

/**
 * FRAMORA Sandbox Runner Cryptographic Attestation Module (Step 4c)
 *
 * Implements asymmetric Ed25519 digital signatures for container/microvm attestations.
 * The runner keeps an Ed25519 private key (RUNNER_PRIVATE_KEY).
 * The API server and database keep ONLY the Ed25519 public key (RUNNER_PUBLIC_KEY).
 *
 * Even if an API process is compromised, it cannot forge an attestation because
 * it does not possess the runner's private key. The database role boundary serves as
 * the primary authorization enforcement.
 */

// Runtime ephemeral test keypair storage (tests generate keys at runtime with zero hardcoding)
let ephemeralTestKeyPair: { publicKey: string; privateKey: string } | null = null;

export function getEphemeralTestKeyPair(): { publicKey: string; privateKey: string } {
  if (!ephemeralTestKeyPair) {
    const { publicKey, privateKey } = crypto.generateKeyPairSync('ed25519', {
      publicKeyEncoding: { type: 'spki', format: 'pem' },
      privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    });
    ephemeralTestKeyPair = { publicKey, privateKey };
  }
  return ephemeralTestKeyPair;
}

export function resetEphemeralTestKeyPair(): void {
  ephemeralTestKeyPair = null;
}

export function getRunnerPublicKey(): string {
  if (process.env.RUNNER_PUBLIC_KEY && process.env.RUNNER_PUBLIC_KEY.trim() !== '') {
    return process.env.RUNNER_PUBLIC_KEY;
  }
  if (process.env.NODE_ENV === 'test') {
    return getEphemeralTestKeyPair().publicKey;
  }
  throw new Error('RUNNER_PUBLIC_KEY is missing. Verification requires configured public key.');
}

export function getRunnerPrivateKey(): string {
  if (process.env.ROLE === 'api' || process.env.SERVICE_NAME === 'api') {
    throw new Error('Security Violation: API server must not have access to RUNNER_PRIVATE_KEY');
  }
  // Hard-coded dev fallback private key removed.
  // Outside tests, a missing RUNNER_PRIVATE_KEY fails closed with no fallback.
  if (process.env.RUNNER_PRIVATE_KEY && process.env.RUNNER_PRIVATE_KEY.trim() !== '') {
    return process.env.RUNNER_PRIVATE_KEY;
  }
  // Tests generate an ephemeral keypair at runtime when no key is explicitly injected
  if (process.env.NODE_ENV === 'test') {
    return getEphemeralTestKeyPair().privateKey;
  }
  throw new Error('Security Violation: RUNNER_PRIVATE_KEY is missing. Runner must fail closed with no fallback.');
}

export const RUNNER_PUBLIC_KEY = process.env.RUNNER_PUBLIC_KEY || '';

export interface AttestationPayload {
  runId: string;
  styleId: string;
  isolationType: string;
  packageHash: string;
  adapterHash: string;
  outputAssetId: string;
}

export function buildAttestationMessage(payload: AttestationPayload): string {
  return `${payload.runId}:${payload.styleId}:${payload.isolationType}:${payload.packageHash}:${payload.adapterHash}:${payload.outputAssetId}`;
}

/**
 * Sign attestation using Ed25519 private key (Runner only)
 */
export function signSandboxAttestation(payload: AttestationPayload, customPrivateKey?: string): string {
  const privateKey = customPrivateKey || getRunnerPrivateKey();
  const data = Buffer.from(buildAttestationMessage(payload), 'utf8');
  const signature = crypto.sign(null, data, privateKey);
  return signature.toString('hex');
}

/**
 * Verify attestation using Ed25519 public key (API and verifiers)
 */
export function verifySandboxAttestationSignature(
  runId: string,
  styleId: string,
  isolationType: string,
  packageHash: string,
  adapterHash: string,
  outputAssetId: string,
  signature: string,
  customPublicKey?: string
): boolean {
  if (!signature || typeof signature !== 'string') return false;
  const publicKey = customPublicKey || getRunnerPublicKey();
  const data = Buffer.from(
    buildAttestationMessage({
      runId: runId || '',
      styleId: styleId || '',
      isolationType: isolationType || '',
      packageHash: packageHash || '',
      adapterHash: adapterHash || '',
      outputAssetId: outputAssetId || '',
    }),
    'utf8'
  );

  try {
    const sigBuf = Buffer.from(signature, 'hex');
    return crypto.verify(null, data, publicKey, sigBuf);
  } catch {
    return false;
  }
}

/**
 * Generates a fresh Ed25519 keypair for production or test isolation
 */
export function generateRunnerKeyPair(): { publicKey: string; privateKey: string } {
  return crypto.generateKeyPairSync('ed25519', {
    publicKeyEncoding: { type: 'spki', format: 'pem' },
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
  });
}
