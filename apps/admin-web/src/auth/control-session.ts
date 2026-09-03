import type { AdminAccessContext } from "./access-policy";

export interface ControlSession {
  accessToken: string;
  apiBaseUrl: string;
  access: AdminAccessContext;
}
