import { invoke } from "@tauri-apps/api/core";

export type DatabaseEngine = "mysql";

export interface DatabaseCapabilities {
    protocolVersion: number;
    engines: Array<{
        engine: DatabaseEngine;
        driverReady: boolean;
    }>;
}

export interface MysqlConnectionInput {
    host: string;
    port: number;
    username: string;
    password: string;
    tlsMode: "required" | "verifyIdentity" | "disabled";
    timeoutSeconds: number;
}

export interface MysqlServerInfo { version: string; latencyMs: number; }

export interface MysqlPoolStatus {
    connected: boolean;
    version: string | null;
    size: number;
    idle: number;
}

export interface ServerCompatibility {
    rawVersion: string;
    family: "mariadb" | "mysqlCompatible" | "unknown";
    major: number | null;
    minor: number | null;
    patch: number | null;
    targetVersion: boolean;
}

export interface MysqlSessionSnapshot {
    state: "connected" | "disconnected" | "unavailable";
    version: string | null;
    size: number;
    idle: number;
    compatibility: ServerCompatibility | null;
}

export interface SchemaMetadata {
    name: string;
    system: boolean;
}

export const database = {
    mysqlEvents: (connectionId: string, schema: string): Promise<string[]> =>
        invoke<string[]>("database_mysql_events", { connectionId, schema }),
    mysqlTriggers: (connectionId: string, schema: string): Promise<string[]> =>
        invoke<string[]>("database_mysql_triggers", { connectionId, schema }),
    mysqlFunctions: (connectionId: string, schema: string): Promise<string[]> =>
        invoke<string[]>("database_mysql_functions", { connectionId, schema }),
    mysqlProcedures: (connectionId: string, schema: string): Promise<string[]> =>
        invoke<string[]>("database_mysql_procedures", { connectionId, schema }),
    mysqlViews: (connectionId: string, schema: string): Promise<string[]> =>
        invoke<string[]>("database_mysql_views", { connectionId, schema }),
    mysqlTables: (connectionId: string, schema: string): Promise<string[]> =>
        invoke<string[]>("database_mysql_tables", { connectionId, schema }),
    mysqlSchemas: (connectionId: string): Promise<SchemaMetadata[]> =>
        invoke<SchemaMetadata[]>("database_mysql_schemas", { connectionId }),
    mysqlSession: (connectionId: string): Promise<MysqlSessionSnapshot> =>
        invoke<MysqlSessionSnapshot>("database_mysql_session", { connectionId }),
    mysqlCompatibility: (connectionId: string): Promise<ServerCompatibility> =>
        invoke<ServerCompatibility>("database_mysql_compatibility", { connectionId }),
    mysqlHealth: (connectionId: string): Promise<void> =>
        invoke<void>("database_mysql_health", { connectionId }),
    connectMysql: (connectionId: string, input: MysqlConnectionInput, useSavedPassword = false): Promise<MysqlServerInfo> =>
        invoke<MysqlServerInfo>("database_mysql_connect", { connectionId, input, useSavedPassword }),
    disconnectMysql: (connectionId: string): Promise<void> =>
        invoke<void>("database_mysql_disconnect", { connectionId }),
    mysqlPoolStatus: (connectionId: string): Promise<MysqlPoolStatus> =>
        invoke<MysqlPoolStatus>("database_mysql_pool_status", { connectionId }),
    probeMysql: (input: MysqlConnectionInput): Promise<MysqlServerInfo> =>
        invoke<MysqlServerInfo>("database_mysql_probe", { input }),
    probeSavedMysql: (input: MysqlConnectionInput, connectionId: string): Promise<MysqlServerInfo> =>
        invoke<MysqlServerInfo>("database_mysql_probe_saved", { input, connectionId }),
    capabilities: (): Promise<DatabaseCapabilities> =>
        invoke<DatabaseCapabilities>("database_capabilities"),
};

export const databaseCredentials = {
    save: (connectionId: string, password: string): Promise<void> =>
        invoke<void>("database_credential_save", { connectionId, password }),
    exists: (connectionId: string): Promise<boolean> =>
        invoke<boolean>("database_credential_exists", { connectionId }),
    remove: (connectionId: string): Promise<void> =>
        invoke<void>("database_credential_delete", { connectionId }),
};
