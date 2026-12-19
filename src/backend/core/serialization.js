const object = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
const stable = (v) => Array.isArray(v) ? v.map(stable) : object(v)
  ? Object.fromEntries(Object.keys(v).sort().map(k => [k, stable(v[k])])) : v;
const encode = (v) => JSON.stringify(stable(v));
const same = (a,b) => encode(a) === encode(b);

async function hash(v) {
  const digest = await crypto.subtle.digest("SHA-256",new TextEncoder().encode(encode(v)));
  return Array.from(new Uint8Array(digest), n => n.toString(16).padStart(2,"0")).join("");
}

export {encode, hash, object, same};
