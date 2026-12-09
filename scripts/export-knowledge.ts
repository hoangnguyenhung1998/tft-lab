import fs from "node:fs";
import path from "node:path";
import { createHash } from "node:crypto";
import type { CurrentSet, SetData } from "../lib/types";

const gen = path.resolve("data/generated");
const out = path.resolve("public/knowledge");
const current = JSON.parse(fs.readFileSync(path.join(gen,"current.json"),"utf8")) as CurrentSet;
const data = JSON.parse(fs.readFileSync(path.join(gen,`set-${current.setNumber}.json`),"utf8")) as SetData;
if (data.meta.number !== current.setNumber || data.meta.patch !== current.patch || data.meta.mutator !== current.mutator) throw new Error("Catalog metadata mismatch");
if (!/^\d+\.\d+$/.test(current.patch) || !Number.isFinite(Date.parse(current.syncedAt))) throw new Error("Invalid catalog version");
for (const entries of [data.champions,data.traits,data.items,data.augments]) {
  if (!entries.length || new Set(entries.map(x=>x.id)).size !== entries.length) throw new Error("Empty catalog or duplicate IDs");
}
const traits = new Set(data.traits.map(t=>t.id));
if (data.champions.some(c=>c.traits.some(t=>!traits.has(t)))) throw new Error("Unresolved trait");
const snapshot = {
  schemaVersion: 1, season: current.setNumber, patch: current.patch,
  build: null, environment: "unverified", region: null,
  source: data.meta.source, sourceUpdatedAt: null, fetchedAt: current.syncedAt,
  generatedAt: current.syncedAt, verifiedAt: null, verificationStatus: "unverified",
  limitations: ["Live region and full build not independently verified", "Client patch is not the TFT patch-note version"],
  catalog: data
};
const bytes = JSON.stringify(snapshot,null,2)+"\n";
const checksum = createHash("sha256").update(bytes).digest("hex");
const file = `set-${current.setNumber}-${current.patch}-${checksum.slice(0,12)}.json`;
fs.mkdirSync(out,{recursive:true});
fs.writeFileSync(path.join(out,file),bytes);
fs.writeFileSync(path.join(out,"knowledge-manifest.json"),JSON.stringify({
  schemaVersion:1, generatedAt:current.syncedAt, availableSeasons:[current.setNumber],
  availableEnvironments:["unverified"], availablePatches:[current.patch],
  latestVerifiedSnapshot:{live:null,pbe:null}, freshnessStatus:"unverified",
  snapshots:[{season:current.setNumber,patch:current.patch,environment:"unverified",url:file,sha256:checksum}],
  limitations:snapshot.limitations
},null,2)+"\n");
console.log("Knowledge export generated; not verified for Live or PBE");
