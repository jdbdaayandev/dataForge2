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

export const database = {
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
