import {readFile,mkdir,writeFile,cp,rm} from 'node:fs/promises';
await rm('dist',{recursive:true,force:true});await mkdir('dist/server',{recursive:true});
let code='';
for(const file of ['domain','repository','service','api']){
 let part=await readFile('src/'+file+'.mjs','utf8');
 code+=part.replace(/^import .*;\s*$/gm,'').replace(/^export /gm,'')+'\n';
}
const assets={};
for(const [route,file,type] of [['/','index.html','text/html'],['/app.js','app.js','text/javascript'],['/styles.css','styles.css','text/css']]){
 assets[route]={body:await readFile('public/'+file,'utf8'),type};
}
code+='\nconst assets='+JSON.stringify(assets)+';\n'+
 'export default {async fetch(request,env){const path=new URL(request.url).pathname;if(path.startsWith("/api/"))return api(request,env.DB);const asset=assets[path];return asset?new Response(asset.body,{headers:{"Content-Type":asset.type+"; charset=utf-8","X-Content-Type-Options":"nosniff"}}):new Response("Not found",{status:404});}};';
await writeFile('dist/server/index.js',code);
await cp('drizzle','dist/drizzle',{recursive:true});
const worker=await import(new URL('../dist/server/index.js',import.meta.url));if(typeof worker.default.fetch!=='function')throw Error('Missing worker');
console.log('Worker build verified.');
