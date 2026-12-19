// A host can be on the opposite team. Encrypt a separate copy for each
// recipient, including the sender's echo. Never put a private key into a roster.
const encoder = new TextEncoder();
const curve = { name: 'ECDH', namedCurve: 'P-256' };
const encode = (buffer) => btoa(String.fromCharCode(...new Uint8Array(buffer)));
const decode = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
let keys;
export let chatKey = null;
export const chatReady = (async () => {
  try {
    keys = await crypto.subtle.generateKey(curve, false, ['deriveKey']);
    chatKey = encode(await crypto.subtle.exportKey('raw', keys.publicKey));
    return chatKey;
  } catch {
    return null;
  }
})();
export const validPublicKey = (s) =>
  typeof s === 'string' && s.length === 88 && /^B[A-Za-z0-9+/]+=$/.test(s);

async function pairKey(peer) {
  const publicKey = await crypto.subtle.importKey('raw', decode(peer.key), curve, false, []);
  return crypto.subtle.deriveKey(
    { ...curve, public: publicKey },
    keys.privateKey,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}
function params(iv, scope, from, to) {
  return { name: 'AES-GCM', iv, additionalData: encoder.encode(JSON.stringify([scope, from, to])) };
}
export async function seal(scope, from, to, payload) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const data = await crypto.subtle.encrypt(
    params(iv, scope, from, to.id),
    await pairKey(to),
    encoder.encode(JSON.stringify(payload)),
  );
  return { to: to.id, iv: encode(iv), data: encode(data) };
}
export async function openCopy(scope, from, { to, iv, data }) {
  const plain = await crypto.subtle.decrypt(
    params(decode(iv), scope, from.id, to),
    await pairKey(from),
    decode(data),
  );
  return JSON.parse(new TextDecoder().decode(plain));
}
