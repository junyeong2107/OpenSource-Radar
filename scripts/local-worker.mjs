import app from "../dist/server/index.js";
import { fixture } from "./local-fixture.mjs";

const localOwner = "radar-local@example.test";
const localHosts = new Set(["127.0.0.1", "localhost"]);
const auth = {
  "oai-authenticated-user-email": localOwner,
  "oai-authenticated-user-id": "radar-local",
};
let seeded = false;

async function seed(env) {
  const request = new Request("http://127.0.0.1/api/write", {
    method: "POST",
    headers: { ...auth, "content-type": "application/json" },
    body: JSON.stringify(fixture),
  });
  const response = await app.fetch(request, env);
  if (!response.ok) {
    throw new Error(`Local fixture write failed (${response.status}): ${await response.text()}`);
  }
}

export default {
  async fetch(request, bindings) {
    if (!localHosts.has(new URL(request.url).hostname)) {
      return new Response("Open the local Radar at http://127.0.0.1.", { status: 403 });
    }

    const env = { DB: bindings.DB, RADAR_OWNER_EMAIL: localOwner };
    if (!seeded) {
      try {
        await seed(env);
        seeded = true;
      } catch (error) {
        console.error(error);
        return new Response("Local Radar fixture could not be loaded. Check the Wrangler log.", { status: 500 });
      }
    }

    const headers = new Headers(request.headers);
    for (const [name, value] of Object.entries(auth)) {
      headers.delete(name);
      if (bindings.RADAR_LOCAL_OWNER === "1") headers.set(name, value);
    }
    return app.fetch(new Request(request, { headers }), env);
  },
};
