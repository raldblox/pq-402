/** Charge for a route with plain node:http. */
import { createServer } from "node:http";
import { nodeListener } from "@pq402/server";
import { gate, handler } from "./gate.js";

// Every request goes through the gate; unpriced routes reach the handler for free.
createServer(nodeListener(gate, handler)).listen(4021, () => {
  console.log("paid endpoint on http://localhost:4021/v1/answer");
});
