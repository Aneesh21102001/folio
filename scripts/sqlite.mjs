import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
export function openDatabase(path){
 const sqlite=new DatabaseSync(path);sqlite.exec('PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL;');
 // v1 databases did not track migrations; inspect the existing schema before adding the column.
 sqlite.exec('BEGIN IMMEDIATE');
 try{
  sqlite.exec(readFileSync(new URL('../drizzle/0000_documents.sql',import.meta.url),'utf8'));
  const columns=sqlite.prepare('PRAGMA table_info(shares)').all();
  if(!columns.some(column=>column.name==='role')){
   sqlite.exec(readFileSync(new URL('../drizzle/0001_share_roles.sql',import.meta.url),'utf8'));
  }
  sqlite.exec('COMMIT');
 }catch(error){sqlite.exec('ROLLBACK');sqlite.close();throw error;}
 return {close:()=>sqlite.close(),prepare(sql){
  const statement=sqlite.prepare(sql);
  return {bind(...args){return {async all(){return {results:statement.all(...args)};},async first(){return statement.get(...args)??null;},async run(){return {meta:{changes:statement.run(...args).changes}};}};}};
 }};
}
