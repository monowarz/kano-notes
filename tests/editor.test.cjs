const {test}=require('node:test'),assert=require('node:assert/strict'),E=require('../src/editor.js');
test('seed headings render semantic HTML, without syntax',()=>{const html=E.fromMarkdown('## Title\n\nA paragraph with **bold** and *italic*.');assert.match(html,/<h2>Title<\/h2>/);assert.match(html,/<strong>bold<\/strong>/);assert.match(html,/<em>italic<\/em>/);assert(!html.includes('##'))});
test('checklist semantics preserve state',()=>{const html=E.fromMarkdown('- [ ] One\n- [x] Two');assert.equal(html,'<ul data-task="true"><li data-checked="false">One</li><li data-checked="true">Two</li></ul>')});
test('Markdown input never injects executable HTML',()=>{const html=E.fromMarkdown('<script>alert(1)</script>\n\n<img src=x onerror=alert(1)>');assert(!html.includes('<script>'));assert(!html.includes('<img'));assert(html.includes('&lt;script&gt;'))});
test('quote, ordered list and code render as distinct block types',()=>{let html=E.fromMarkdown('> Quote\n\n1. Item\n\n```\nconst a=1;\n```');assert.match(html,/<blockquote>Quote<\/blockquote>/);assert.match(html,/<ol><li>Item<\/li><\/ol>/);assert.match(html,/<pre><code>const a=1;<\/code><\/pre>/)});
test('empty note starts with editable blank paragraph',()=>assert.equal(E.fromMarkdown(''),'<p><br></p>'));
test('nonempty list item continues; blank, whitespace and browser placeholders exit',()=>{
 for(const content of ['One','0','a b'])assert.equal(E.listEnterAction(content),'continue');
 for(const content of ['', '  ', '\u200b','\ufeff','\n'])assert.equal(E.listEnterAction(content),'exit');
});
test('numbered list imported with non-default start retains starting number',()=>assert.match(E.fromMarkdown('3. Third\n4. Fourth'),/<ol start="3"><li>Third<\/li><li>Fourth<\/li><\/ol>/));
