/** Charge for a route in an Express app. */
import express from "express";
import { nodeListener } from "@pq402/server";
import { gate, handler } from "./gate.js";

const app = express();
const paid = nodeListener(gate, handler);

// Mount the gate before any body parser: it needs the raw bytes the client signed.
app.post("/v1/answer", (req, res) => paid(req, res));

// Free routes stay ordinary Express routes, with whatever middleware you like.
app.get("/health", (_req, res) => {
  res.send("ok");
});

app.listen(4021, () => console.log("paid endpoint on http://localhost:4021/v1/answer"));
