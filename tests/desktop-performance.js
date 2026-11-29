'use strict';
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const open=require('./harness');

(async()=>{
 const browser=await chromium.launch();
 try{
  const {p}=await open(browser,1440,900);
  const errors=[];
  p.on('pageerror',error=>errors.push(error.message));
  await p.waitForFunction(()=>window.ViveIntelUI&&window.ViveDiscovery);
  const result=await p.evaluate(()=>{
   const t=window.__T, intel=window.__viveIntel;
   t.go('banks');
   t.go('banks'); // Generate the initial desktop header and rail templates.
   const header=document.querySelector('.topbar'),rail=document.querySelector('.rail-sidebar');
   const saved=intel.run(),before=window.__viveIntelRev;
   t.go('banks');
   const stableChrome=header===document.querySelector('.topbar')&&rail===document.querySelector('.rail-sidebar');
   t.go('wallet');
   const reused=intel.run()===saved&&window.__viveIntelRev===before;
   t.dbg().accounts.push({id:'test-perf-new',name:'Cuenta de prueba',kind:'savings',currency:'DOP',opened:t.fn.today(),opening:9000});
   t.inv();
   const latest=intel.run(),fresh=latest!==saved&&latest.snapshot.accounts.some(account=>account.id==='test-perf-new');
   return {stableChrome,reused,fresh,desktopHasDock:!!document.querySelector('.vive-mobile-dock')};
  });
  assert.deepEqual(result,{stableChrome:true,reused:true,fresh:true,desktopHasDock:false});

  // Spotlight must read the current document even after closing and reopening.
  await p.keyboard.press('Control+k');
  await p.locator('#v71-search-input').fill('Cuenta de prueba');
  await p.getByRole('option').filter({hasText:'Cuenta de prueba'}).waitFor();
  await p.keyboard.press('Escape');
  await p.evaluate(()=>{
   const t=window.__T;
   t.dbg().accounts.find(account=>account.id==='test-perf-new').name='Cuenta renovada';
   t.inv();
  });
  await p.keyboard.press('Control+k');
  await p.locator('#v71-search-input').fill('Cuenta renovada');
  await p.getByRole('option').filter({hasText:'Cuenta renovada'}).waitFor();
  await p.keyboard.press('Escape');

  await p.setViewportSize({width:390,height:844});
  await p.locator('.vive-mobile-dock').waitFor({state:'visible'});
  await p.setViewportSize({width:1440,height:900});
  await p.locator('.vive-mobile-dock').waitFor({state:'detached'});
  assert.deepEqual(errors,[]);
  console.log('Escritorio: caché e invalidación, actualización incremental, Spotlight y cambio de plataforma aprobados.');
 }finally{await browser.close()}
})().catch(error=>{console.error(error);process.exitCode=1});
