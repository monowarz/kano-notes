// Regression suites for the pre-existing split workspace intentionally select
// the actual user-accessible split-layout preference. Museum-first behavior is
// independently exercised by museum-shell.test-runner.cjs without this helper.
module.exports=function classicLayout(browser){
 const make=browser.newContext.bind(browser);
 browser.newContext=async(...args)=>{const c=await make(...args);await c.addInitScript(()=>{try{if(!sessionStorage.getItem('kano-layout'))sessionStorage.setItem('kano-layout','split')}catch{}});return c};
 const page=browser.newPage.bind(browser);
 browser.newPage=async(...args)=>{const p=await page(...args);await p.context().addInitScript(()=>{try{if(!sessionStorage.getItem('kano-layout'))sessionStorage.setItem('kano-layout','split')}catch{}});return p};return browser;
}
