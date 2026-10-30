import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const copilot=readFileSync(new URL('../apps/web/components/AxiomCopilot.jsx',import.meta.url),'utf8');
const terminal=readFileSync(new URL('../apps/web/components/Terminal.jsx',import.meta.url),'utf8');

test('All PascalCase JSX components and icons in AxiomCopilot are imported or declared',()=>{
 const componentTags=new Set([...copilot.matchAll(/<([A-Z][A-Za-z0-9]*)\b/g)].map(match=>match[1]));
 const namedImports=[...copilot.matchAll(/import\s*\{([^}]+)\}\s*from\s*['"][^'"]+['"]/g)]
  .flatMap(match=>match[1].split(',').map(name=>name.trim().split(/\s+as\s+/).pop()));
 const defaultImports=[...copilot.matchAll(/import\s+([A-Z][A-Za-z0-9]*)\s+from\s+['"][^'"]+['"]/g)].map(match=>match[1]);
 const locallyDeclared=[...copilot.matchAll(/function\s+([A-Z][A-Za-z0-9]*)\s*\(/g)].map(match=>match[1]);
 const defined=new Set([...namedImports,...defaultImports,...locallyDeclared]);
 const missing=[...componentTags].filter(name=>!defined.has(name));
 assert.deepEqual(missing,[], 'Missing JSX imports/declarations: '+missing.join(', '));
});

test('Copilot has working tools and resizable panel state',()=>{
 assert.match(copilot,/const\s*\[\s*toolSection\s*,\s*setToolSection\s*\]\s*=\s*useState/);
 assert.match(copilot,/const\s*\[\s*panelWidth\s*,\s*setPanelWidth\s*\]\s*=\s*useState/);
 assert.match(copilot,/function\s+beginResize\s*\(/);
 assert.match(copilot,/window\.addEventListener\('axiom:toggle-ai'/);
 assert.match(copilot,/document\.documentElement\.classList\.toggle\('axiom-ai-open'/);
 assert.match(terminal,/dispatchEvent\(new Event\("axiom:toggle-ai"\)\)/);
});
