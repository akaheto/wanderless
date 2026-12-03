// Vercel entry point. vercel.json routes every path here, so the page, its script and
// the search all pass the same password check — no file is served around it.
import { createHandler } from "../lib/app.mjs";

export default createHandler();
