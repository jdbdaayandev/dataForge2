import {describe,it,expect} from 'vitest';
import {toolTitles,toolTabId,type ToolId} from '../src/layouts/tool-registry';
describe('tool workspace registry',()=>{
 it('has unique reserved tab identities',()=>{const ids=Object.keys(toolTitles) as ToolId[];expect(ids.length).toBe(8);expect(new Set(ids.map(toolTabId)).size).toBe(ids.length);expect(ids.every(id=>toolTabId(id).startsWith('__tool_'))).toBe(true);});
 it('has nonempty labels',()=>{expect(Object.values(toolTitles).every(title=>title.trim().length>0)).toBe(true);});
});
