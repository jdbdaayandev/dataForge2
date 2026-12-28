import {describe,it,expect} from 'vitest';
import {addDesignerTask,removeDesignerTask,designerOrder} from '../src/features/automation/workflow-designer';
import type {SavedWorkflow} from '../src/features/automation/workflow-storage';
const fresh=():SavedWorkflow=>({version:1,name:'Test',workflow:{id:'w',tasks:[]},configurations:[]});
describe('workflow designer',()=>{it('orders dependent tasks',()=>{const a=addDesignerTask(fresh(),'a','backup','c','r',[]);const b=addDesignerTask(a,'b','query','c','q',['a']);expect(designerOrder(b).map(t=>t.id)).toEqual(['a','b']);expect(()=>removeDesignerTask(b,'a')).toThrow();});it('removes unused configurations',()=>{const a=addDesignerTask(fresh(),'a','backup','c','r',[]);expect(removeDesignerTask(a,'a').configurations).toEqual([]);});it('rejects unknown dependencies',()=>expect(()=>addDesignerTask(fresh(),'a','query','c','r',['missing'])).toThrow());});
