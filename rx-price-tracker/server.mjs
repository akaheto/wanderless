#!/usr/bin/env node
// Local server: serves the page and answers /api/search. No dependencies — Node 18.17+.
//   node server.mjs                     then open http://localhost:5178
//   PORT=8080 node server.mjs           another port
//   APP_PASSWORD=... node server.mjs    ask for a password (any user name)

import { createServer } from "node:http";
import { createHandler } from "./lib/app.mjs";

const PORT = Number(process.env.PORT) || 5178;
const HOST = process.env.HOST || "127.0.0.1";

createServer(createHandler()).listen(PORT, HOST, () => {
  console.log(`Rx price tracker running: http://localhost:${PORT}${process.env.APP_PASSWORD ? " (password required)" : ""}`);
});
