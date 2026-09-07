import { applyDecorators, SetMetadata } from "@nestjs/common";

export const IS_PUBLIC_KEY = "mansa:is-public";
export const REQUIRED_PERMISSIONS_KEY = "mansa:required-permissions";
export const PERMISSION_SCOPE_KEY = "mansa:permission-scope";
export const REQUIRED_ENTITLEMENTS_KEY = "mansa:required-entitlements";
export const MFA_REQUIRED_KEY = "mansa:mfa-required";
export const AUTHENTICATED_ONLY_KEY = "mansa:authenticated-only";

export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
export const RequireAuthenticated = () => SetMetadata(AUTHENTICATED_ONLY_KEY, true);
export const RequirePermissions = (...permissions: string[]) =>
  SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions);

export const RequireMfa = () => SetMetadata(MFA_REQUIRED_KEY, true);

export const RequireSelfPermissions = (...permissions: string[]) =>
  applyDecorators(
    SetMetadata(REQUIRED_PERMISSIONS_KEY, permissions),
    SetMetadata(PERMISSION_SCOPE_KEY, "SELF"),
  );

export const RequireSelfEntitlements = (...entitlements: string[]) =>
  applyDecorators(
    SetMetadata(REQUIRED_ENTITLEMENTS_KEY, entitlements),
    SetMetadata(PERMISSION_SCOPE_KEY, "SELF"),
  );
