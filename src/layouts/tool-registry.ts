export const toolTitles = {health:'Database Health',sensitive:'Sensitive Data Detector',security:'Database Security Auditor',indexes:'Smart Index Advisor',automation:'Automation Management',workflow:'Workflow Designer',anonymization:'Data Anonymization',generator:'Data Generator',migration:'Migration Wizard'} as const;
export type ToolId = keyof typeof toolTitles;
export const toolTabId = (id:ToolId) => `__tool_${id}__`;
