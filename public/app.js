const $=id=>document.getElementById(id);
let users=[],user=localStorage.getItem('folio-user')||'alex',docs=[],active=null,filter='all';
let dirty=false,saveTimer=null,saving=null,busy=false,toastTimer=null;
const editor=$('editor'), title=$('title');
const canEdit=()=>active?.access_role==='owner'||active?.access_role==='editor';
const roleLabel=role=>role==='owner'?'Owner':role==='editor'?'Editor':'Viewer';
const who=id=>users.find(u=>u.id===id)||{name:'Unknown',initials:'?',color:'#64756a'};
const el=(tag,cls,text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n;};
function toast(message){$('toast').textContent=message;$('toast').hidden=false;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').hidden=true,6000);}
async function api(path,method='GET',body){
 const response=await fetch('/api'+path,{method,headers:{'x-demo-user':user,'Content-Type':'application/json'},...(body!==undefined?{body:JSON.stringify(body)}:{})});
 const data=await response.json();if(!response.ok)throw Error(data.error||'Request failed.');return data;
}
const safeTags=new Set(['p','div','h1','h2','h3','ul','ol','li','strong','b','em','i','u','br','span']);
function encode(node){
 if(node.nodeType===Node.TEXT_NODE)return [node.textContent];
 if(node.nodeType!==Node.ELEMENT_NODE)return [];
 let tag=node.tagName.toLowerCase(),children=Array.from(node.childNodes).flatMap(encode);
 if(tag==='span'){
  const style=node.style;
  if(style.fontWeight==='bold'||Number(style.fontWeight)>=600)children=[{tag:'strong',children}];
  if(style.fontStyle==='italic')children=[{tag:'em',children}];
  if(style.textDecoration.includes('underline'))children=[{tag:'u',children}];
  return children;
 }
 return safeTags.has(tag)?[{tag,children}]:children;
}
function decode(node){if(typeof node==='string')return document.createTextNode(node);if(!safeTags.has(node.tag))return document.createTextNode('');const n=el(node.tag);for(const c of node.children)n.append(decode(c));return n;}
function setStatus(text){$('save-status').textContent=text;}
function wordCount(){$('words').textContent=(editor.innerText.trim().match(/\S+/g)||[]).length+' words';}
function openDoc(doc){
 active=doc;dirty=false;clearTimeout(saveTimer);
 $('empty').hidden=true;$('workspace').hidden=false;title.value=doc.title;
 editor.replaceChildren(...doc.content.map(decode));wordCount();
 selection=null;
 const editable=canEdit();
 editor.contentEditable=String(editable);editor.setAttribute('aria-readonly',String(!editable));
 title.readOnly=!editable;$('save').disabled=!editable;
 document.querySelectorAll('.toolbar button,.toolbar select').forEach(control=>control.disabled=!editable);
 $('footer-status').textContent=editable?'Changes are saved to the server':'View-only access · Contact the owner to request editing';
 $('access-label').textContent=doc.owner_id===user?'Owned by you':roleLabel(doc.access_role)+' · Shared by '+who(doc.owner_id).name;
 $('share').textContent=doc.owner_id===user?'Share':'Access';
 setStatus(editable?'All changes saved':'Read only');renderList();
}
function closeDoc(){active=null;dirty=false;clearTimeout(saveTimer);$('workspace').hidden=true;$('empty').hidden=false;renderList();}
function updateLocalList(doc){const item={id:doc.id,title:doc.title,owner_id:doc.owner_id,updated_at:doc.updated_at,revision:doc.revision,access_role:doc.access_role,shared_count:doc.shared_with.length};docs=[item,...docs.filter(d=>d.id!==doc.id)];renderList();}
function renderList(){
 const owned=docs.filter(d=>d.owner_id===user),shared=docs.filter(d=>d.owner_id!==user);
 $('count-all').textContent=docs.length;$('count-owned').textContent=owned.length;$('count-shared').textContent=shared.length;
 const source=filter==='owned'?owned:filter==='shared'?shared:docs;
 const query=$('search').value.toLowerCase();const visible=source.filter(d=>d.title.toLowerCase().includes(query));
 $('list-title').textContent=filter==='owned'?'Owned by me':filter==='shared'?'Shared with me':'All documents';
 $('list-meta').textContent=visible.length+' '+(visible.length===1?'document':'documents');
 $('list').replaceChildren();
 if(!visible.length)$('list').append(el('p','empty-list',query?'No matching documents.':filter==='shared'?'Nothing shared with you yet.':'Your documents will appear here.'));
 for(const d of visible){
  const button=el('button','doc-card'+(active?.id===d.id?' selected':''));button.append(el('span','doc-icon','▤'));
  const body=el('div','card-body');body.append(el('strong','',d.title));
  body.append(el('small','',d.owner_id===user?(d.shared_count?'Owned · Shared with '+d.shared_count:'Owned by you'):roleLabel(d.access_role)+' · Shared by '+who(d.owner_id).name));
  body.append(el('small','',new Date(d.updated_at).toLocaleString(undefined,{month:'short',day:'numeric',hour:'numeric',minute:'2-digit'})));
  button.append(body);button.onclick=()=>navigate(async()=>openDoc(await api('/documents/'+d.id)));$('list').append(button);
 }
}
async function load(){docs=await api('/documents');renderList();}
function changed(){if(!canEdit())return;dirty=true;setStatus('Unsaved changes');wordCount();clearTimeout(saveTimer);saveTimer=setTimeout(()=>save().catch(e=>toast(e.message)),850);}
async function save(){
 clearTimeout(saveTimer);
 if(saving){await saving;if(dirty)return save();return;}
 if(!canEdit()||!dirty)return;
 const id=active.id, revision=active.revision,content=Array.from(editor.childNodes).flatMap(encode),name=title.value;
 dirty=false;setStatus('Saving…');
 saving=(async()=>{try{const doc=await api('/documents/'+id,'PUT',{title:name,content,revision});active=doc;updateLocalList(doc);setStatus(dirty?'Unsaved changes':'All changes saved');}
 catch(e){dirty=true;setStatus('Not saved');throw e;}finally{saving=null;}})();
 await saving;if(dirty)return save();
}
async function navigate(action){
 if(busy)return;busy=true;
 try{await save();await action();}catch(e){toast(e.message);}finally{busy=false;}
}
async function create(input={}){const doc=await api('/documents','POST',input);updateLocalList(doc);filter='all';document.querySelectorAll('.nav').forEach(b=>b.classList.toggle('active',b.dataset.filter==='all'));openDoc(doc);editor.focus();}
function showAccount(){const u=who(user);$('user').value=user;$('avatar').textContent=u.initials;$('avatar').style.background=u.color;}
$('new').onclick=$('empty-new').onclick=()=>navigate(()=>create());
$('import').onclick=()=>$('file').click();
$('file').onchange=async()=>{const file=$('file').files[0];$('file').value='';if(!file)return;if(!/\.txt$/i.test(file.name)||file.size>150000){toast('Choose a .txt file no larger than 150 KB.');return;}
 try{const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer());await navigate(()=>create({title:file.name.replace(/\.txt$/i,'').slice(0,120)||'Imported document',text}));}catch{toast('Could not read this file. Use UTF-8 plain text.');}};
$('user').onchange=()=>{const target=$('user').value;showAccount();navigate(async()=>{user=target;localStorage.setItem('folio-user',user);showAccount();closeDoc();await load();});};
document.querySelectorAll('.nav').forEach(b=>b.onclick=()=>{filter=b.dataset.filter;document.querySelectorAll('.nav').forEach(n=>n.classList.toggle('active',n===b));renderList();});
$('search').oninput=renderList;
$('refresh').onclick=()=>navigate(async()=>{await load();if(active){try{openDoc(await api('/documents/'+active.id));}catch(e){closeDoc();toast(e.message);}}});
title.oninput=changed;editor.oninput=changed;
$('save').onclick=()=>save().catch(e=>toast(e.message));
editor.addEventListener('paste',e=>{if(!canEdit())return;e.preventDefault();document.execCommand('insertText',false,e.clipboardData.getData('text/plain'));changed();});
editor.addEventListener('drop',e=>e.preventDefault());
let selection=null;
document.addEventListener('selectionchange',()=>{const s=getSelection();if(s.rangeCount&&editor.contains(s.anchorNode)&&editor.contains(s.focusNode)){selection=s.getRangeAt(0).cloneRange();for(const b of document.querySelectorAll('[data-command]')){if(!['undo','redo'].includes(b.dataset.command))b.setAttribute('aria-pressed',String(document.queryCommandState(b.dataset.command)));}}});
function restoreSelection(){editor.focus();if(selection&&editor.contains(selection.commonAncestorContainer)){const s=getSelection();s.removeAllRanges();s.addRange(selection);}}
document.querySelectorAll('[data-command]').forEach(b=>{b.onmousedown=e=>e.preventDefault();b.onclick=()=>{if(!canEdit())return;restoreSelection();document.execCommand(b.dataset.command,false,null);changed();};});
$('format').onchange=()=>{if(!canEdit())return;restoreSelection();document.execCommand('formatBlock',false,$('format').value);changed();};
let shareBusy=false;
async function updateShare(method,userId,role){
 if(shareBusy)return;
 shareBusy=true;
 const controls=Array.from($('share-dialog').querySelectorAll('button,select'));
 controls.forEach(c=>c.disabled=true);
 try{
  const updated=await api('/documents/'+active.id+'/shares',method,{userId,role});
  openDoc(updated);updateLocalList(active);
  toast(method==='DELETE'?'Access removed.':'Access updated.');
 }catch(error){toast(error.message);}
 finally{shareBusy=false;controls.forEach(c=>c.disabled=false);renderShare();}
}
function renderShare(){
 const owner=active.owner_id===user;$('share-description').textContent=active.title+' · '+(owner?'Manage who can view or edit this document.':'Only the owner can change access.');
 $('people').replaceChildren();
 const people=[{user_id:active.owner_id,role:'owner'},...active.share_permissions];
 for(const {user_id:id,role} of people){
  const person=who(id),row=el('div','person'),av=el('span','avatar',person.initials);av.style.background=person.color;
  row.append(av,el('strong','',person.name));
  if(owner&&role!=='owner'){
   const select=el('select','person-role');select.setAttribute('aria-label','Access for '+person.name);
   select.append(new Option('Viewer','viewer'),new Option('Editor','editor'));select.value=role;
   select.onchange=()=>updateShare('POST',id,select.value);row.append(select);
   const b=el('button','secondary','Remove');b.onclick=()=>updateShare('DELETE',id);row.append(b);
  }else row.append(el('span','person-role',roleLabel(role)));
  $('people').append(row);
 }
 $('grant-form').hidden=!owner;$('recipient').replaceChildren();
 for(const u of users.filter(u=>u.id!==user&&!active.shared_with.includes(u.id)))$('recipient').append(new Option(u.name,u.id));
 $('grant-form').querySelector('button').disabled=!$('recipient').options.length;
}
$('share').onclick=()=>navigate(async()=>{const latest=await api('/documents/'+active.id);openDoc(latest);renderShare();$('share-dialog').showModal();});
$('close-share').onclick=()=>$('share-dialog').close();
$('share-dialog').addEventListener('cancel',e=>{if(shareBusy)e.preventDefault();});
$('grant-form').onsubmit=e=>{e.preventDefault();updateShare('POST',$('recipient').value,$('grant-role').value);};
window.addEventListener('beforeunload',e=>{if(dirty||saving){e.preventDefault();e.returnValue='';}});
document.addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='s'){e.preventDefault();save().catch(err=>toast(err.message));}});
try{users=await api('/users');if(!users.some(u=>u.id===user))user='alex';for(const u of users)$('user').append(new Option(u.name,u.id));showAccount();await load();}catch(e){toast(e.message);}
