import {createContext,useContext,useLayoutEffect} from 'react';
export const ToolCloseContext=createContext<((guard:()=>boolean)=>()=>void)|null>(null);
export function useToolCloseGuard(guard:()=>boolean){const register=useContext(ToolCloseContext);useLayoutEffect(()=>register?.(guard),[register,guard]);}
