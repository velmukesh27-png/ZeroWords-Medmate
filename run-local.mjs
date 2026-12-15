import express from "express";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { config } from "dotenv";

config({path: [".env.local",".env"],quiet:true});
for(const key of ["VITE_SUPABASE_URL","VITE_SUPABASE_PUBLISHABLE_KEY","SUPABASE_SERVICE_ROLE_KEY"]){
  if(!process.env[key]) throw new Error("Missing "+key+" in .env.local");
}
if(!existsSync("dist/index.html")) throw new Error("Build the app first with pnpm run build.");
const {default:app}=await import("./api/[action].ts");
app.get("/api/{*path}",(_req,res)=>res.sendStatus(404));
app.use(express.static("dist"));
app.get("/{*path}",(_req,res)=>res.sendFile(resolve("dist/index.html")));
const port=Number(process.env.PORT||5186);
app.listen(port,"127.0.0.1",()=>console.log("MedMate running at http://127.0.0.1:"+port));

