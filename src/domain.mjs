export const users = Object.freeze([
 {id:'alex', name:'Alex Morgan', initials:'AM', color:'#356b58'},
 {id:'priya', name:'Priya Shah', initials:'PS', color:'#8263a0'},
 {id:'jordan', name:'Jordan Lee', initials:'JL', color:'#a36b39'}
]);
export const blank = [{tag:'p',children:[]}];
export class HttpError extends Error { constructor(status,message){super(message);this.status=status;} }
export function titleOf(value){
 if(typeof value!=='string'||!value.trim()||value.trim().length>120)throw new HttpError(400,'Enter a title between 1 and 120 characters.');
 return value.trim();
}
const tags = new Set(['p','div','h1','h2','h3','ul','ol','li','strong','b','em','i','u','br','span']);
export function contentOf(value){
 if(!Array.isArray(value))throw new HttpError(400,'Invalid document content.');
 let count=0,chars=0;
 function read(n,depth){
  if(++count>20000||depth>25)throw new HttpError(400,'Document is too complex.');
  if(typeof n==='string'){chars+=n.length;if(chars>150000)throw new HttpError(413,'Document exceeds 150,000 characters.');return n;}
  if(!n||!tags.has(n.tag)||!Array.isArray(n.children))throw new HttpError(400,'Unsupported document formatting.');
  return {tag:n.tag,children:n.tag==='br'?[]:n.children.map(x=>read(x,depth+1))};
 }
 return value.length?value.map(n=>read(n,0)):blank;
}
export function importText(text){
 if(typeof text!=='string'||!text.trim()||text.length>150000||text.includes('\0'))throw new HttpError(400,'Choose a non-empty UTF-8 text file under 150,000 characters.');
 return text.replace(/\r\n?/g,'\n').split('\n').map(line=>({tag:'p',children:line?[line]:[]}));
}
