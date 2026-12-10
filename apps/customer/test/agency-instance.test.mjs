import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {stripTypeScriptTypes} from 'node:module';
const source=await readFile(new URL('../../../packages/config/src/lib/runtime-environment.ts',import.meta.url),'utf8');
const fn=stripTypeScriptTypes(source.replace(/^import.*?;$/m,'').replaceAll('export ',''));
function env({hostname='taxi.example.test',production=true,agencyDemo=false,tenantSlug='habana',search='?agencia=elsewhere'}={}){
 const entries=new Map([['taxi-agency','old-agency'],['taxi-demo-agency','previous']]);
 const local={getItem:k=>entries.get(k),setItem:(k,v)=>entries.set(k,v)};
 return Function('globalThis','location','localStorage','production',fn+';return createAppEnvironment(production)')({__TAXI_CONFIG__:{tenantSlug,agencyDemo}},{hostname,search,origin:'https://'+hostname},local,production);
}
test('el dominio de la agencia nunca elige tenant por query ni por preferencias antiguas',()=>{
 assert.equal(env().tenantSlug,'habana');assert.equal(env({tenantSlug:'otra'}).tenantSlug,'otra');
 assert.equal(env({agencyDemo:true}).agencyMode,'fixed');
 assert.equal(env({hostname:'localhost',agencyDemo:true}).agencyMode,'fixed');
 assert.equal(env({production:false,agencyDemo:true}).agencyMode,'fixed');
 assert.equal(env({production:false,hostname:'localhost'}).agencyMode,'fixed');
});
test('solo una demo local de desarrollo acepta seleccionar otra agencia',()=>{
 const local=env({production:false,hostname:'localhost',agencyDemo:true});
 assert.equal(local.tenantSlug,'elsewhere');assert.equal(local.agencyMode,'demo');
});
const authSource=await readFile(new URL('../../../packages/auth/src/lib/taxi-auth.service.ts',import.meta.url),'utf8');
const section=authSource.slice(authSource.indexOf('  private async loadProfile('),authSource.indexOf('  ngOnDestroy('));
const AuthMock=Function(stripTypeScriptTypes('class AuthMock {'+section+'}')+';return AuthMock;')();
async function checkProfile({mode='fixed',tenant='A',role='customer',active=true,uid='U'}={}){
 let saved;const fake=new AuthMock();
 Object.assign(fake,{config:{agencyMode:mode,tenantSlug:'local'},currentUserSubject:{value:{id:uid}},currentProfileSubject:{next:v=>saved=v},
 supabase:{from:()=>({select:()=>({eq:()=>({single:async()=>({data:{id:'U',tenant_id:tenant,role}})})})})},
 tenantsRepo:{getBrandingBySlug:async()=>({data:active?{tenant_id:'A'}:null})}});
 const profile=await fake.loadProfile('U');return [profile,saved];
}
test('solo perfila pasajeros de la agencia configurada: no expone una sesión antigua, ajena, de chofer o inactiva',async()=>{
 for(const params of [{tenant:'B'},{role:'driver'},{role:'platform_admin'},{active:false}]){
  assert.deepEqual(await checkProfile(params),[null,null]);
 }
 assert.equal((await checkProfile())[0].tenantId,'A');
 assert.deepEqual(await checkProfile({uid:'different'}),[null,undefined]);
 assert.equal((await checkProfile({mode:'operator',role:'driver'}))[0].role,'driver');
});
