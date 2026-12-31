// Build a local, self-contained review page beside the lossless captures.
// Each thumbnail links to the untouched 1280 x 800 source frame.
import {readFile,writeFile} from 'node:fs/promises';
import {resolve} from 'node:path';
import {pathToFileURL} from 'node:url';
import {chromium} from 'playwright';
import assert from 'node:assert/strict';
const dir=resolve('tmp/bjorli10',process.argv[2]);
const {frames,errors}=JSON.parse(await readFile(dir+'/views.json','utf8'));
assert.deepEqual(errors,[]);
const cards=frames.map(({file,pose,settings})=>{
 assert.match(file,/^[a-z]+-[a-z]+\.png$/);
 const title=pose.label+' · '+settings['time-of-day']+' h · '+settings['cloud-cover']+'% cloud';
 return '<a href="'+file+'"><img src="'+file+'" alt="'+title+'">'+title+'</a>';
});
const html='<!doctype html><meta charset="utf-8"><title>Bjorli • AS 33 Me</title><style>body{background:#10191c;color:#f0f4ef;font:14px system-ui;margin:18px}main{display:grid;grid-template-columns:repeat(3,1fr);gap:16px 8px}a{color:inherit;text-decoration:none}a:hover{color:#8ee7d1}img{width:100%;display:block;margin-bottom:5px}h1{font-size:22px}</style><h1>Bjorli · AS 33 Me · 21 June · 12 kt</h1><main>'+cards.join('')+'</main>';
await writeFile(dir+'/index.html',html);
const browser=await chromium.launch({channel:'chrome'});
try{
 const page=await browser.newPage({viewport:{width:1024,height:600}});
 await page.goto(pathToFileURL(dir+'/index.html').href);
 assert.ok(await page.evaluate(()=>Array.from(document.images).every(i=>i.naturalWidth===1280&&i.naturalHeight===800)));
 await page.screenshot({path:dir+'/overview.jpg',quality:90,fullPage:true});
}finally{await browser.close();}
