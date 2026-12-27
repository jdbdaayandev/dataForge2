export class ModelHistory<T> {
 private past: T[] = [];
 private future: T[] = [];
 constructor(public current: T, private readonly equal: (a:T,b:T)=>boolean, private readonly limit=30) {}
 get canUndo(){return this.past.length>0;}
 get canRedo(){return this.future.length>0;}
 record(next:T){if(this.equal(this.current,next))return false;this.past.push(this.current);if(this.past.length>this.limit)this.past.shift();this.current=next;this.future=[];return true;}
 undo(){if(!this.canUndo)return undefined;this.future.push(this.current);this.current=this.past.pop()!;return this.current;}
 redo(){if(!this.canRedo)return undefined;this.past.push(this.current);this.current=this.future.pop()!;return this.current;}
}
