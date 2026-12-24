import {users,HttpError} from './domain.mjs';
import {DocumentRepository} from './repository.mjs';
import {DocumentService} from './service.mjs';
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}});
async function body(request){
 const raw=await request.text();
 if(raw.length>1600000)throw new HttpError(413,'Request is too large.');
 try{const value=JSON.parse(raw);if(!value||typeof value!=='object'||Array.isArray(value))throw Error();return value;}catch{throw new HttpError(400,'Invalid JSON request.');}
}
export async function api(request,db){
 try{
  const path=new URL(request.url).pathname,method=request.method;
  if(path==='/api/health'&&method==='GET')return json({status:'ok'});
  if(path==='/api/users'&&method==='GET')return json(users);
  const user=request.headers.get('x-demo-user');
  if(!users.some(u=>u.id===user))throw new HttpError(401,'Choose a demo user.');
  const service=new DocumentService(new DocumentRepository(db));
  if(path==='/api/documents'){
   if(method==='GET')return json(await service.list(user));
   if(method==='POST')return json(await service.create(user,await body(request)),201);
  }
  const match=path.match(/^\/api\/documents\/([a-f0-9-]+)(?:\/(shares))?$/);
  if(match){
   const id=match[1];
   if(match[2]==='shares'&&(method==='POST'||method==='DELETE')){
    const data=await body(request); return json(await service.share(id,user,data.userId,method==='POST',data.role));
   }
   if(!match[2]&&method==='GET')return json(await service.get(id,user));
   if(!match[2]&&method==='PUT')return json(await service.save(id,user,await body(request)));
  }
  throw new HttpError(404,'Endpoint not found.');
 }catch(error){
  if(error instanceof HttpError)return json({error:error.message},error.status);
  console.error(JSON.stringify({level:'error',event:'api_failure',message:error.message}));
  return json({error:'Something went wrong. Please try again.'},500);
 }
}
