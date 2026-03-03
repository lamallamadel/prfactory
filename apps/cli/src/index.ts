#!/usr/bin/env node
import { Command } from "commander";
import fs from "node:fs";
import yaml from "js-yaml";
import fetch from "node-fetch";

const API = process.env.PRF_API ?? "http://localhost:8080";

const program = new Command();
program.name("prf").description("Agentic PR Factory CLI").version("0.1.0");

program.command("init")
  .description("Initialize .agent scaffolding in current repo")
  .action(() => {
    fs.mkdirSync(".agent/intent", { recursive: true });
    fs.mkdirSync(".agent/zones", { recursive: true });
    console.log("Created .agent/intent and .agent/zones");
  });

program.command("intent:create")
  .description("Create intent from YAML file")
  .requiredOption("--repo <repo>")
  .requiredOption("--ref <ref>")
  .requiredOption("--zone <zoneId>")
  .requiredOption("--file <path>")
  .action(async (opts) => {
    const raw = fs.readFileSync(opts.file, "utf-8");
    const spec = yaml.load(raw) as any;
    const r = await fetch(API + "/v1/intents", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ repo: opts.repo, ref: opts.ref, zoneId: opts.zone, spec })
    });
    const out = await r.json();
    console.log(JSON.stringify(out, null, 2));
  });

program.command("run")
  .description("Start a run for an intent id")
  .requiredOption("--intent <intentId>")
  .action(async (opts) => {
    const r = await fetch(API + "/v1/runs", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ intentId: opts.intent })
    });
    const out = await r.json();
    console.log(JSON.stringify(out, null, 2));
  });

program.command("status")
  .description("Get run status")
  .requiredOption("--run <runId>")
  .action(async (opts) => {
    const r = await fetch(API + "/v1/runs/" + opts.run);
    const out = await r.json();
    console.log(JSON.stringify(out, null, 2));
  });

program.parse();
