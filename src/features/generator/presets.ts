import {validate,type Config,type Field} from './generator';
const field=(name: string,kind:Field['kind'],rules?:Field['rules']):Field=>({name,kind,...(rules?{rules}:{})});
const id=()=>field('id','sequence');
const names=()=>[field('first_name','first_name'),field('last_name','last_name'),field('full_name','full_name')];
const date=(name:string)=>field(name,'date',{start:'1970-01-01',end:'2005-12-31'});
const list=(name:string,values:string)=>field(name,'list',{values});
const amount=(name:string)=>field(name,'amount',{min:'10',max:'5000',precision:'2'});
export const presets=[
 {id:'accounts',label:'User accounts',table:'test_users',fields:()=>[id(),...names(),field('username','username'),field('email','email'),field('password','bcrypt_test_password'),field('is_active','constant',{values:'1'}),field('created_at','datetime'),field('updated_at','updated_from_created')]},
 {id:'employees',label:'Employees',table:'test_employees',fields:()=>[id(),...names(),field('email','email'),date('birth_date'),field('age','age_from_birth'),list('department','IT\nFinance\nHR\nOperations'),field('hire_date','date'),field('city','city')]},
 {id:'customers',label:'Customers',table:'test_customers',fields:()=>[id(),...names(),field('email','email'),field('city','city'),field('created_at','datetime')]},
 {id:'inventory',label:'Inventory',table:'test_inventory',fields:()=>[id(),field('sku','uuid'),list('category','Office supplies\nElectronics\nFurniture'),field('quantity','integer',{min:'0',max:'500'}),amount('unit_price'),field('total_amount','total_from_quantity')]},
 {id:'transactions',label:'Transactions',table:'test_transactions',fields:()=>[id(),field('reference','uuid'),field('quantity','integer',{min:'1',max:'20'}),amount('unit_price'),field('total_amount','total_from_quantity'),list('status','Pending\nPaid\nCancelled'),field('created_at','datetime')]},
 {id:'demographics',label:'Philippine demographics',table:'test_demographics',fields:()=>[id(),...names(),date('birth_date'),field('age','age_from_birth'),field('city','city')]},
] as const;
export function createPreset(key:string,rows=1000,seed=42):Config{
 const preset=presets.find(p=>p.id===key);if(!preset)throw Error('Unknown generator preset.');
 const config:Config={table:preset.table,rows,seed,fields:preset.fields()};validate(config);return config;
}
