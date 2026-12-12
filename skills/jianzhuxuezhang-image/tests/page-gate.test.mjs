import test from 'node:test';
import assert from 'node:assert/strict';
import {uploadReference,checkReferences,runImageEdit} from '../scripts/browser-workflow.mjs';
const page='https://www.jianzhuxuezhang.com/ai/banana_modifier/operate';
function tabFixture(sameName=false){
 let url=page;
 const stats={uploads:0,pickers:0};
 const loc={getByRole(){return this},locator(){return this},filter(){return this},
  waitFor:async()=>{},click:async()=>{},count:async()=>0,evaluate:async()=>[]};
 const playwright={...loc,locator(sel){return {...loc,count:async()=>Number(sameName && sel.startsWith('[title='))}},
   async waitForEvent(){stats.pickers++;url='https://example.org/redirect';return {setFiles:async()=>stats.uploads++}}};
 return {stats,tab:{playwright,url:async()=>url}};
}
test('redirect during picker stops transfer',async()=>{
 const {stats,tab}=tabFixture();
 await assert.rejects(uploadReference(tab,'demo.png','demo.png'),/Unexpected page/);
 assert.deepEqual(stats,{uploads:0,pickers:1});
});
test('same filename cannot authorize reuse',async()=>{
 const {stats,tab}=tabFixture(true);
 await assert.rejects(uploadReference(tab,'demo.png','demo.png'),/prior reference/);
 assert.equal(stats.pickers,0);
});
test('wrong page or changed reference',async()=>{
 const {tab}=tabFixture();
 await assert.rejects(checkReferences(tab,['old-id']),/changed/);
 await assert.rejects(runImageEdit({...tab,url:async()=>page+'/other'},{referencePath:'demo.png'}),/Unexpected page/);
});