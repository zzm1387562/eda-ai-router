import {AsyncLocalStorage} from 'node:async_hooks';
const work=new AsyncLocalStorage();
export const scope=()=>work.getStore();
export const scoped=(ctx,fn)=>work.run(ctx,fn);
export function writerKey(){
 const lane=scope()?.row;
 return lane?'board-writer:'+ (lane.project||'new:'+lane.id):'board-writer';
}
export const bookKey=()=>scope()?.row?.id||'';
