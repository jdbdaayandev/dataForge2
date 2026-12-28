import { validateObjectIdentity, verifyObjectDefinition, type ObjectIdentity } from './object-identity';
export function assertUnchangedDefinition(target: ObjectIdentity, expected: ObjectIdentity & {ddl:string}, current: ObjectIdentity & {ddl:string}) {
    validateObjectIdentity(target);
    verifyObjectDefinition(target, expected);
    verifyObjectDefinition(target, current);
    if (expected.ddl !== current.ddl) throw new Error('Object definition changed. Refresh and review before applying.');
}
export function matchesDropConfirmation(name:string, confirmation:string):boolean {
    return name.length > 0 && name === confirmation;
}
