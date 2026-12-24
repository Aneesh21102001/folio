import {createServer} from 'node:http';
import {mkdirSync,readFileSync} from 'node:fs';
import {api} from '../src/api.mjs';
import {openDatabase} from './sqlite.mjs';
mkdirSync('data',{recursive:true});
const db=openDatabase(process.env.DB_PATH||'data/folio.sqlite');
const files={'/':['index.html','text/html; charset=utf-8'],'/app.js':['app.js','text/javascript; charset=utf-8'],'/styles.css':['styles.css','text/css; charset=utf-8']};
const server=createServer(async(req,res)=>{
 try{
  let response;
  const path=new URL(req.url,'http://localhost').pathname;
  if(path.startsWith('/api/')){
   const request=new Request('http://localhost'+req.url,{method:req.method,headers:req.headers,...(!['GET','HEAD'].includes(req.method)?{body:req,duplex:'half'}:{})});
   response=await api(request,db);
  }else if(files[path]){const [file,type]=files[path];response=new Response(readFileSync(new URL('../public/'+file,import.meta.url)),{headers:{'Content-Type':type}});}
  else response=new Response('Not found',{status:404});
  res.writeHead(response.status,Object.fromEntries(response.headers));res.end(Buffer.from(await response.arrayBuffer()));
 }catch(error){console.error(error.message);res.writeHead(500);res.end('Server error');}
});
const port=Number(process.env.PORT||3000);
server.listen(port,'0.0.0.0',()=>console.log('Folio running at http://localhost:'+port));
