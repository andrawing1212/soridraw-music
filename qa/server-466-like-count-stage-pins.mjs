// EXACT per-environment inventory pins for the ACTIVE 466 Workers (offline stage input).
// Companion digests: read-only copy of scripts/app511-pinned-release-plan.json
// (commit d71d61f4c1534508b6fe6cedf7b0712dc8939e6b, git blob a13c9ee66154c75f7997958964841d942eb25f8d) plan.<env>.originalModules.
// ONLY the core digest is replaced (active composed-input core, == ACTIVE_466_CORE_PINS), and the
// PREVIEW registration root (owner-follow-replay-registration-p0.mjs, 15 -> 16) is added as
// instructed by the orchestrator (LEAD-1 #7649849624 / LEAD-2 #7649073118). That plan file, its
// execution, its approval and its traffic/upload code are NOT reused or run.
// UNVERIFIED against the live bytes: companions are the reference digests; a live input that
// differs in ANY module or hash is refused by qa/server-466-like-count-stage-offline.mjs.
// Nothing here is inferred: unknown environments/names/UUIDs have no entry => fail closed.
export const ACTIVE_466_PROFILES=Object.freeze({
 preview:Object.freeze({
  versionId:'ee109820-06bd-4555-a0ac-e5ff73cdb83c',
  deploymentId:'cdbce989-7f0d-43c8-99a3-c0c892867d16',
  mainModule:'owner-follow-replay-registration-p0.mjs',
  coreModule:'preview-entry.mjs',
  coreSha256:'d6f0a4e66979db77cb17c344a375bd5af8dfd1787c1235b23de7500d0454f708',
  totalModules:16,
  nestedModules:13,
  inventory:Object.freeze([
   Object.freeze({name:'app605/owner-follow-auth-epoch-532.mjs',sha256:'16c5475d578e862bd24000e860188c24a9abf5d6412a027642345d2f8d920cac'}),
   Object.freeze({name:'app605/owner-follow-commit-proof-557.mjs',sha256:'35cc3e1d667aa590f5b104964385705c86693fe5f7c110d287e2923b7509d508'}),
   Object.freeze({name:'app605/owner-follow-http-539.mjs',sha256:'4fe5e77c7786b9acff289dc6dcecac105989f52aaabb67b83d22ff1255aaa8e9'}),
   Object.freeze({name:'app605/owner-follow-outbox-529.mjs',sha256:'adfde3a8db099bbca7a2cf42f72ec94f5ea1be77ffc6992da878440cfac94631'}),
   Object.freeze({name:'app605/owner-follow-postcommit-555.mjs',sha256:'1040400326f1e43d12e3a248616146cfa80c303d7e2a2711eaa2b24092db72df'}),
   Object.freeze({name:'app605/owner-follow-qa-boundary-577.mjs',sha256:'d412949a70caaaa536cdc898ca32e1b438d0fe75d62707822beb7911bff87b40'}),
   Object.freeze({name:'app605/owner-follow-service-601.mjs',sha256:'ab7b7e0a741bb4a4dce4e34b644f8d56a9130e9726b9807f206897631a8db2c5'}),
   Object.freeze({name:'app605/public-follow-dual-ack-671.mjs',sha256:'60a5599cf4d3d3f294a47d41fc74d9325ae92c28911c867af7f313c9d131969b'}),
   Object.freeze({name:'app605/public-follow-http-669.mjs',sha256:'64518224529c809b9ee46b3db97bec88e6722bab18f38010430f15c4763b7e77'}),
   Object.freeze({name:'app605/public-follow-proven-pair-669.mjs',sha256:'71c9b2015b04939c7b3d30acbcf18df0c652c2d1207d258998871b195f61e6e1'}),
   Object.freeze({name:'app607/owner-follow-current-auth-547.mjs',sha256:'e9c35433acfe67fddb1f2ad5b2fa39b800d8228dc4f51ff6017b4cbd72229354'}),
   Object.freeze({name:'app607/owner-follow-enrollment-544.mjs',sha256:'8caaddafc2facf3bdd859db807062b4f4da33077213be7c3fddbfade650375c2'}),
   Object.freeze({name:'app607/owner-follow-precommit-557.mjs',sha256:'e74be14adae93b20d33c1022d0799a6b84821b4561e77e4c6f2fa396c773574d'}),
   Object.freeze({name:'owner-follow-entry-607.mjs',sha256:'94d96147c57d741362935b3742e5d582174c387d671a0eaa3e9c9cdf6a8f7b91'}),
   Object.freeze({name:'owner-follow-replay-registration-p0.mjs',sha256:'6cc65b643c58cfc6b94f9dd0ad5bacbec269ee3ff7197b51af535f1dda901824'}),
   Object.freeze({name:'preview-entry.mjs',sha256:'d6f0a4e66979db77cb17c344a375bd5af8dfd1787c1235b23de7500d0454f708'}),
  ]),
 }),
 production:Object.freeze({
  versionId:'533084d3-3e9b-43ad-a448-95946bf3e984',
  deploymentId:'1024d81f-275e-4b96-923b-289e095981e3',
  mainModule:'entry.mjs',
  coreModule:'production-main.mjs',
  coreSha256:'5381398c2155ae9c4b160a6fbfbe31234ff9a7174d4b3af1064cc1e85fefc6c3',
  totalModules:15,
  nestedModules:11,
  inventory:Object.freeze([
   Object.freeze({name:'app605/owner-follow-auth-epoch-532.mjs',sha256:'16c5475d578e862bd24000e860188c24a9abf5d6412a027642345d2f8d920cac'}),
   Object.freeze({name:'app605/owner-follow-commit-proof-557.mjs',sha256:'35cc3e1d667aa590f5b104964385705c86693fe5f7c110d287e2923b7509d508'}),
   Object.freeze({name:'app605/owner-follow-http-539.mjs',sha256:'4fe5e77c7786b9acff289dc6dcecac105989f52aaabb67b83d22ff1255aaa8e9'}),
   Object.freeze({name:'app605/owner-follow-outbox-529.mjs',sha256:'adfde3a8db099bbca7a2cf42f72ec94f5ea1be77ffc6992da878440cfac94631'}),
   Object.freeze({name:'app605/owner-follow-postcommit-555.mjs',sha256:'1040400326f1e43d12e3a248616146cfa80c303d7e2a2711eaa2b24092db72df'}),
   Object.freeze({name:'app605/owner-follow-qa-boundary-577.mjs',sha256:'d412949a70caaaa536cdc898ca32e1b438d0fe75d62707822beb7911bff87b40'}),
   Object.freeze({name:'app605/owner-follow-service-601.mjs',sha256:'11eba83263755bd819778ce9085ce66681b9414915155209aad010c2c0eb02b7'}),
   Object.freeze({name:'app605/public-follow-dual-ack-671.mjs',sha256:'60a5599cf4d3d3f294a47d41fc74d9325ae92c28911c867af7f313c9d131969b'}),
   Object.freeze({name:'app605/public-follow-http-669.mjs',sha256:'64518224529c809b9ee46b3db97bec88e6722bab18f38010430f15c4763b7e77'}),
   Object.freeze({name:'app605/public-follow-proven-pair-669.mjs',sha256:'71c9b2015b04939c7b3d30acbcf18df0c652c2d1207d258998871b195f61e6e1'}),
   Object.freeze({name:'app607/owner-follow-precommit-557.mjs',sha256:'d20cd68063167a55e48bd55fd6564532376083d78fd9f948a8d627610f673095'}),
   Object.freeze({name:'entry.mjs',sha256:'77a115467f34a80dfbe8b11aa9f186d561dddc7796035d4add96b9293f2749b1'}),
   Object.freeze({name:'production-follow-797.mjs',sha256:'8c30881bad3f7cab96eca95a5d907041b5e33df3a3b30e025a762b8a63f9c160'}),
   Object.freeze({name:'production-main.mjs',sha256:'5381398c2155ae9c4b160a6fbfbe31234ff9a7174d4b3af1064cc1e85fefc6c3'}),
   Object.freeze({name:'release-shared-like-scheduler.mjs',sha256:'e6a8da734db817bfb127399a35ba6f3790cfef8c9b67a57b44ab6feb724ed23a'}),
  ]),
 }),
});
