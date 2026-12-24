import {users,blank,HttpError,titleOf,contentOf,importText} from './domain.mjs';
export class DocumentService {
 constructor(repo){this.repo=repo;}
 async list(user){return this.repo.list(user);}
 async get(id,user){
  const doc=await this.repo.accessible(id,user);
  if(!doc)throw new HttpError(404,'Document not found or no longer shared with you.');
  const permissions=await this.repo.shares(id);
  return {...doc,content:JSON.parse(doc.content),shared_with:permissions.map(x=>x.user_id),share_permissions:permissions};
 }
 async create(user,input){
  const time=new Date().toISOString();
  const doc={id:crypto.randomUUID(),owner_id:user,title:titleOf(input.title??'Untitled document'),
   content:input.text===undefined?blank:contentOf(importText(input.text)),created_at:time,updated_at:time};
  await this.repo.insert(doc);return this.get(doc.id,user);
 }
 async save(id,user,input){
  const doc=await this.get(id,user);
  if(doc.access_role==='viewer')throw new HttpError(403,'You have view-only access to this document.');
  if(!Number.isInteger(input.revision)||input.revision<1)throw new HttpError(400,'Invalid revision.');
  const title=titleOf(input.title),content=contentOf(input.content);
  if(doc.revision!==input.revision||!await this.repo.update(id,user,input.revision,title,content,new Date().toISOString())){
   const latest=await this.get(id,user);
   if(latest.access_role==='viewer')throw new HttpError(403,'You have view-only access to this document.');
   throw new HttpError(409,'A newer version exists. Copy your local changes and reopen the document before editing again.');
  }
  return this.get(id,user);
 }
 async share(id,user,target,grant,role){
  const doc=await this.get(id,user);
  if(doc.owner_id!==user)throw new HttpError(403,'Only the owner can manage sharing.');
  if(target===user||!users.some(u=>u.id===target))throw new HttpError(400,'Choose another demo user.');
  if(grant){
   // Existing API clients that omit role keep the original Editor behavior.
   const selectedRole=role===undefined?'editor':role;
   if(!['viewer','editor'].includes(selectedRole))throw new HttpError(400,'Choose Viewer or Editor access.');
   await this.repo.grant(id,target,selectedRole);
  }else await this.repo.revoke(id,target);
  return this.get(id,user);
 }
}
