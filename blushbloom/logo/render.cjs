const {chromium}=require('playwright');const fs=require('fs');
(async()=>{const b=await chromium.launch();const p=await b.newPage({deviceScaleFactor:4});
for(const [cls,out] of [['dark','blush-bloom-logo.png'],['light','blush-bloom-logo-light.png']]){
 const html=fs.readFileSync(__dirname+'/logo.html','utf8').replace('LOGOCLASS',cls);
 await p.setContent(html,{waitUntil:'networkidle'});await p.evaluate(()=>document.fonts.ready);
 await p.locator('#L').screenshot({path:__dirname+'/'+out,omitBackground:true});}
await b.close();})();
