const {test}=require('node:test'),assert=require('node:assert/strict');
test('Legends iframe origin allowlist rejects credentials, paths, query and arbitrary websites',async()=>{
 const {legendsOrigin}=await import('../src/legends-companion.mjs');
 assert.equal(legendsOrigin('https://legends-demo.web.app/'),'https://legends-demo.web.app');
 assert.equal(legendsOrigin('https://legends-demo.firebaseapp.com'),'https://legends-demo.firebaseapp.com');
 assert.equal(legendsOrigin('https://legends.example.org','https://legends.example.org'),'https://legends.example.org');
 for(const url of ['https://web.app.evil.test','https://foo.web.app.evil.test','http://foo.web.app','https://user:pass@foo.web.app','https://foo.web.app/a','https://foo.web.app/?a=1','https://foo.web.app:444','javascript:alert(1)','https://example.org'])assert.equal(legendsOrigin(url),'',url);
});
