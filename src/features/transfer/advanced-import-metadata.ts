import type { ValidationColumn, ValidationType } from './advanced-validation';
import type { DestinationColumn } from './import-mapping';
export function validationMetadata(c:DestinationColumn):ValidationColumn {
 const raw=c.type.toLowerCase().trim();const unsigned=/\bunsigned\b/.test(raw);let type:ValidationType;
 const integer=/^(tinyint|smallint|mediumint|int|integer|bigint)(?:\(\d+\))?(?: unsigned)?(?: zerofill)?$/.exec(raw);
 const decimal=/^decimal\((\d+),(\d+)\)(?: unsigned)?(?: zerofill)?$/.exec(raw);
 const text=/^(?:varchar|char)\((\d+)\)$/.exec(raw);
 if(integer){const bits={tinyint:8,smallint:16,mediumint:24,int:32,integer:32,bigint:64} as const;type={kind:'integer',bits:bits[integer[1] as keyof typeof bits],unsigned:unsigned||/zerofill/.test(raw)};}
 else if(decimal)type={kind:'decimal',precision:Number(decimal[1]),scale:Number(decimal[2]),unsigned:unsigned||/zerofill/.test(raw)};
 else if(text)type={kind:'text',maxCharacters:Number(text[1])};
 else throw Error(`Advanced preview does not support ${c.name}: ${c.type}.`);
 return {name:c.name,nullable:c.nullable,hasDefault:c.defaultValue!==null,generated:/(?:virtual|stored|persistent) generated/i.test(c.extra),autoIncrement:/auto_increment/i.test(c.extra),type};
}
