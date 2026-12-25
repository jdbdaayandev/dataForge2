import { invoke } from '@tauri-apps/api/core';

export type ManagedObjectKind = 'procedure' | 'function' | 'trigger' | 'event' | 'view';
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
    readDefinition: (input) => invoke<ObjectDefinition>('database_object_definition', { input }),
};
