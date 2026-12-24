import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {api} from '../src/api.mjs';
import {openDatabase} from '../scripts/sqlite.mjs';
function fixture(t,path=':memory:'){
 const db=openDatabase(path);t.after(()=>db.close());
 return async(user,route,method='GET',body)=>{
  const response=await api(new Request('http://test/api'+route,{method,headers:{'x-demo-user':user},...(body!==undefined?{body:JSON.stringify(body)}:{})}),db);
  return [response.status,await response.json()];
 };
}
test('owner creates, grants, editor saves rich text, non-owner cannot grant, revocation enforced',async t=>{
 const call=fixture(t);
 const [status,doc]=await call('alex','/documents','POST',{title:'Team notes'});
 assert.equal(status,201);const route='/documents/'+doc.id;
 assert.equal((await call('priya',route))[0],404);
 assert.deepEqual((await call('priya','/documents'))[1],[]);
 assert.equal((await call('alex',route+'/shares','POST',{userId:'priya'}))[0],200);
 assert.equal((await call('priya','/documents'))[1][0].owner_id,'alex');
 const content=[{tag:'h1',children:['Summary']},{tag:'p',children:[{tag:'strong',children:['Bold']},{tag:'em',children:['italic']},{tag:'u',children:['underlined']}]},{tag:'ul',children:[{tag:'li',children:['Item']}]}];
 const [saved,updated]=await call('priya',route,'PUT',{title:'Renamed',revision:doc.revision,content});
 assert.equal(saved,200);assert.deepEqual(updated.content,content);
 assert.equal((await call('alex',route))[1].title,'Renamed');
 assert.equal((await call('alex',route,'PUT',{title:'Stale',revision:doc.revision,content}))[0],409);
 assert.equal((await call('priya',route+'/shares','POST',{userId:'jordan'}))[0],403);
 assert.equal((await call('alex',route+'/shares','DELETE',{userId:'priya'}))[0],200);
 assert.equal((await call('priya',route,'PUT',{title:'No',revision:updated.revision,content}))[0],404);
 assert.equal((await call('priya',route))[0],404);
});
test('text import, validation, unsupported formatting and identity',async t=>{
 const call=fixture(t);
 const [status,doc]=await call('alex','/documents','POST',{title:'Imported',text:'hello\r\n<script>no</script>'});
 assert.equal(status,201);assert.deepEqual(doc.content,[{tag:'p',children:['hello']},{tag:'p',children:['<script>no</script>']}]);
 assert.equal((await call('alex','/documents','POST',{title:' '}))[0],400);
 assert.equal((await call('alex','/documents','POST',{text:''}))[0],400);
 assert.equal((await call('alex','/documents/'+doc.id,'PUT',{title:'x',revision:1,content:[{tag:'script',children:['bad']}]}))[0],400);
 assert.equal((await call('not-user','/documents'))[0],401);
});
test('documents and grants survive database reopen',async t=>{
 const dir=mkdtempSync(join(tmpdir(),'folio-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'db.sqlite');let db=openDatabase(path);
 const request=(user,path,method='GET',body)=>api(new Request('http://test/api'+path,{method,headers:{'x-demo-user':user},...(body?{body:JSON.stringify(body)}:{})}),db);
 const doc=await (await request('alex','/documents','POST',{title:'Persistent',text:'Notes'})).json();
 await request('alex','/documents/'+doc.id+'/shares','POST',{userId:'priya'});db.close();db=openDatabase(path);
 try{const reopened=await (await request('priya','/documents/'+doc.id)).json();assert.equal(reopened.title,'Persistent');assert.deepEqual(reopened.shared_with,['priya']);}finally{db.close();}
});

test('viewer can read but cannot edit or share; owner can upgrade or downgrade',async t=>{
 const call=fixture(t);
 const [status,doc]=await call('alex','/documents','POST',{title:'Role test',text:'Original'});
 assert.equal(status,201);assert.equal(doc.access_role,'owner');
 const route='/documents/'+doc.id;
 assert.equal((await call('alex',route+'/shares','POST',{userId:'priya',role:'admin'}))[0],400);
 assert.equal((await call('priya',route))[0],404);
 let result=await call('alex',route+'/shares','POST',{userId:'priya',role:'viewer'});
 assert.equal(result[0],200);assert.deepEqual(result[1].share_permissions,[{user_id:'priya',role:'viewer'}]);
 assert.equal((await call('priya','/documents'))[1][0].access_role,'viewer');
 const [readStatus,view]=await call('priya',route);assert.equal(readStatus,200);assert.equal(view.access_role,'viewer');
 const input={title:'Edited',revision:view.revision,content:[{tag:'p',children:['Changed']}]};
 assert.equal((await call('priya',route,'PUT',input))[0],403);
 assert.equal((await call('priya',route+'/shares','POST',{userId:'priya',role:'editor'}))[0],403);
 assert.deepEqual((await call('alex',route))[1].content,doc.content);
 assert.equal((await call('alex',route+'/shares','POST',{userId:'priya',role:'editor'}))[0],200);
 const [saved,edited]=await call('priya',route,'PUT',input);assert.equal(saved,200);assert.equal(edited.access_role,'editor');
 assert.equal((await call('alex',route+'/shares','POST',{userId:'priya',role:'viewer'}))[0],200);
 assert.equal((await call('priya',route,'PUT',{...input,revision:edited.revision}))[0],403);
 assert.equal((await call('alex',route+'/shares','DELETE',{userId:'priya'}))[0],200);
 assert.equal((await call('priya',route))[0],404);
});

test('v1 database upgrades existing documents and shares to Editor without data loss',async t=>{
 const {DatabaseSync}=await import('node:sqlite');
 const {readFileSync}=await import('node:fs');
 const dir=mkdtempSync(join(tmpdir(),'folio-v1-'));t.after(()=>rmSync(dir,{recursive:true,force:true}));
 const path=join(dir,'db.sqlite'),old=new DatabaseSync(path);
 old.exec(readFileSync(new URL('../drizzle/0000_documents.sql',import.meta.url),'utf8'));
 const id='aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee',now=new Date().toISOString();
 old.prepare('INSERT INTO documents(id,owner_id,title,content,revision,created_at,updated_at) VALUES(?,?,?,?,?,?,?)').run(id,'alex','Legacy notes',JSON.stringify([{tag:'p',children:['Legacy content']}]),4,now,now);
 old.prepare('INSERT INTO shares(document_id,user_id) VALUES(?,?)').run(id,'priya');old.close();
 const db=openDatabase(path);
 try{
  const response=await api(new Request('http://test/api/documents/'+id,{headers:{'x-demo-user':'priya'}}),db);
  assert.equal(response.status,200);const doc=await response.json();
  assert.equal(doc.access_role,'editor');assert.equal(doc.revision,4);assert.equal(doc.title,'Legacy notes');
  assert.equal(doc.content[0].children[0],'Legacy content');
 }finally{db.close();}
 const reopened=openDatabase(path);reopened.close(); // migration is idempotent locally
});
