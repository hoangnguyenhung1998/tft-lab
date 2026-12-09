import fs from "node:fs";
import { RawCdragon } from "../lib/sync/schema";
import { detectLiveSet } from "../lib/sync/detect";

async function json(url:string) {
  const r=await fetch(url,{signal:AbortSignal.timeout(90000)});
  if(!r.ok) throw new Error("HTTP "+r.status);
  return r.json();
}
async function main(){
  const results: Record<string,unknown>[]=[];
  let versions:string[]=[];
  try { versions=await json("https://ddragon.leagueoflegends.com/api/versions.json"); } catch(e){results.push({source:"riot-versions",error:String(e)});}
  const patches=[...new Set(versions.slice(0,3).map(v=>v.split(".").slice(0,2).join(".")))];
  for(const version of ["latest",...patches,"pbe"]){
    const root="https://raw.communitydragon.org/"+version;
    try{
      const metadata=await json(root+"/content-metadata.json");
      const raw=RawCdragon.parse(await json(root+"/cdragon/tft/en_us.json"));
      const entry=detectLiveSet(raw.setData).entry;
      results.push({source:"communitydragon",version,build:metadata.version??null,environment:version==="pbe"?"pbe":"unverified",season:entry.number,mutator:entry.mutator,champions:entry.champions.length,traits:entry.traits.length,verificationStatus:"unverified"});
    }catch(e){results.push({source:"communitydragon",version,error:String(e)});}
  }
  for(const version of versions.slice(0,3)){
    try{
      const raw=await json("https://ddragon.leagueoflegends.com/cdn/"+version+"/data/en_US/tft-champion.json");
      const ids=Object.keys(raw.data??{});
      const seasons=[...new Set(ids.map(id=>id.match(/TFTSet(\d+)/i)?.[1]).filter(Boolean))];
      results.push({source:"riot-ddragon",version,environment:"unverified",seasons,championKeys:ids.length,verificationStatus:"unverified"});
    }catch(e){results.push({source:"riot-ddragon",version,error:String(e)});}
  }
  fs.mkdirSync("upstream-report",{recursive:true});
  fs.writeFileSync("upstream-report/sources.json",JSON.stringify({checkedAt:new Date().toISOString(),results},null,2));
  console.log(JSON.stringify(results,null,2));
  const candidates=results.filter(r=>r.season===19 || (Array.isArray(r.seasons)&&r.seasons.includes("19")));
  const summary=process.env.GITHUB_STEP_SUMMARY;
  if(summary) fs.appendFileSync(summary,"\n## Set 19 source discovery\n\n"+(candidates.length?candidates.map(r=>`- ${r.source} / ${r.version} / ${r.environment}: candidate only, not verified`).join("\n"):"No Set 19 candidate detected.")+"\n");
}
void main().catch(e=>{console.error(e);process.exitCode=1;});
