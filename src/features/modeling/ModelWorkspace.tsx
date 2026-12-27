import { useCallback, useState } from 'react';
import { ReactFlow, ReactFlowProvider, Background, Controls, MiniMap, Handle, Position, addEdge, useNodesState, useEdgesState, useReactFlow, type Node, type NodeProps, type Edge, type Connection } from '@xyflow/react';
import { ArrowLeft, Plus, LayoutGrid, Maximize, Trash2 } from 'lucide-react';
import { Button } from '../../components/ui';
import '@xyflow/react/dist/style.css';
import './model-workspace.css';
type TableNode = Node<{name:string; columns:string[]}, 'table'>;
function TableCard({data,selected}:NodeProps<TableNode>){return <div className={'hex-model-table'+(selected?' selected':'')}><Handle type="target" position={Position.Left}/><strong>{data.name}</strong>{data.columns.map((c,i)=><div key={i}>{c}</div>)}<Handle type="source" position={Position.Right}/></div>}
const nodeTypes={table:TableCard};
function Designer({onBack}:{onBack:()=>void}){
 const [nodes,setNodes,onNodesChange]=useNodesState<TableNode>([]);
 const [edges,setEdges,onEdgesChange]=useEdgesState<Edge>([]);
 const [sequence,setSequence]=useState(1);
 const [name,setName]=useState('');
 const [error,setError]=useState('');
 const {fitView,screenToFlowPosition}=useReactFlow<TableNode,Edge>();
 const addTable=()=>{const label=name.trim()||`table_${sequence}`;if(nodes.some(n=>n.data.name.toLowerCase()===label.toLowerCase())){setError('Table name already exists.');return;}setError('');setNodes(old=>[...old,{id:crypto.randomUUID(),type:'table',position:screenToFlowPosition({x:260+sequence%5*30,y:180+sequence%5*30}),data:{name:label,columns:['id · BIGINT · PK']}}]);setSequence(n=>n+1);setName('');};
 const connect=useCallback((c:Connection)=>{if(c.source!==c.target)setEdges(old=>addEdge({...c,type:'smoothstep'},old));},[setEdges]);
 const remove=()=>{const ids=new Set(nodes.filter(n=>n.selected).map(n=>n.id));setNodes(old=>old.filter(n=>!ids.has(n.id)));setEdges(old=>old.filter(e=>!e.selected&&!ids.has(e.source)&&!ids.has(e.target)));};
 const layout=()=>{setNodes(old=>old.map((n,i)=>({...n,position:{x:(i%4)*260,y:Math.floor(i/4)*160}})));requestAnimationFrame(()=>void fitView({padding:.2}));};
 return <section className="hex-model"><header><Button size="compact" onClick={onBack}><ArrowLeft size={14}/>Hide</Button><strong>Database Model</strong><span className="hex-model-spacer"/><span>Unsaved local draft</span></header><div className="hex-model-toolbar"><input aria-label="Table name" placeholder="Table name" value={name} maxLength={64} onChange={e=>setName(e.target.value)} onKeyDown={e=>{if(e.key==='Enter')addTable();}}/><Button size="compact" onClick={addTable}><Plus size={14}/>Add table</Button><Button size="compact" disabled={!nodes.length} onClick={layout}><LayoutGrid size={14}/>Arrange</Button><Button size="compact" disabled={!nodes.length} onClick={()=>void fitView({padding:.2})}><Maximize size={14}/>Fit</Button><Button size="compact" disabled={!nodes.some(n=>n.selected)&&!edges.some(e=>e.selected)} onClick={remove}><Trash2 size={14}/>Remove selected</Button>{error&&<span role="alert">{error}</span>}</div><div className="hex-model-canvas"><ReactFlow nodes={nodes} edges={edges} nodeTypes={nodeTypes} onNodesChange={onNodesChange} onEdgesChange={onEdgesChange} onConnect={connect} deleteKeyCode={null} minZoom={.15} maxZoom={2} fitView><Background gap={20}/><Controls/><MiniMap pannable zoomable/></ReactFlow>{!nodes.length&&<div className="hex-model-empty">Add a table to start your diagram.</div>}</div><footer>{nodes.length} tables · {edges.length} visual relationships · No database changes</footer></section>;
}
export default function ModelWorkspace(props:{onBack:()=>void}){return <ReactFlowProvider><Designer {...props}/></ReactFlowProvider>}
