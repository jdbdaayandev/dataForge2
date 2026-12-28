import { invoke } from '@tauri-apps/api/core';

import { validateObjectIdentity, verifyObjectDefinition, type ManagedObjectKind } from './object-identity';
export type { ManagedObjectKind } from './object-identity';
export interface ObjectRequest {
    connectionId: string;
    database: string;
    name: string;
    kind: ManagedObjectKind;
}
export interface ObjectDefinition {
    database: string;
    name: string;
    kind: ManagedObjectKind;
    ddl: string;
    sqlMode: string | null;
    characterSetClient: string | null;
    collationConnection: string | null;
}
export interface ObjectManagementDriver {
    readDefinition(input: ObjectRequest): Promise<ObjectDefinition>;
}
export const mysqlObjectDriver: ObjectManagementDriver = {
    async readDefinition(input) {
        validateObjectIdentity(input);
        if (!input.connectionId.trim()) throw new Error('Connection is required');
        const result = await invoke<ObjectDefinition>('database_object_definition', { input });
        verifyObjectDefinition(input, result);
        return result;
    },
};
