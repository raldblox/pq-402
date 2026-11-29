/**
 * Charge for a route in a Hono app. The adapter maps a Fetch API Request to
 * the gate and back, so the same code runs on Node, Bun, Deno or Workers.
 */
import { serve } from "@hono/node-server";
import type { GateRequest, Handler, PaymentGate } from "@pq402/server";
import { Hono } from "hono";
import { gate, handler } from "./gate.js";

async function paidFetch(gate: PaymentGate, handler: Handler, request: Request): Promise<Response> {
  const url = new URL(request.url);
  const gateRequest: GateRequest = {
    method: request.method,
    target: url.pathname + url.search,
    url: request.url,
    header: (name) => request.headers.get(name) ?? undefined,
    body: new Uint8Array(await request.arrayBuffer()),
  };
  const out = await gate.handle(gateRequest, handler);
  return new Response(new Uint8Array(out.body), { status: out.status, headers: out.headers });
}

const app = new Hono();
app.post("/v1/answer", (c) => paidFetch(gate, handler, c.req.raw));
app.get("/health", (c) => c.text("ok"));

serve({ fetch: app.fetch, port: 4021 }, () =>
  console.log("paid endpoint on http://localhost:4021/v1/answer"),
);
