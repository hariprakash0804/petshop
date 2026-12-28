import { PermissionKey, RoleName } from '@petshop/shared';
import { AppError } from './errors';

export interface AuthUser {
  id: string;
  email: string;
  roles: RoleName[];
  permissions: PermissionKey[];
}

export function requireAuth(user: AuthUser | null): AuthUser {
  if (!user) {
    throw new AppError('Authentication required', 'UNAUTHENTICATED');
  }
  return user;
}

export function requireRole(user: AuthUser | null, allowedRoles: RoleName[]): AuthUser {
  const authenticated = requireAuth(user);
  const hasRole = authenticated.roles.some((role) => allowedRoles.includes(role));
  if (!hasRole) {
    throw new AppError('Insufficient role privileges', 'FORBIDDEN');
  }
  return authenticated;
}

export function requirePermission(user: AuthUser | null, permission: PermissionKey): AuthUser {
  const authenticated = requireAuth(user);
  if (authenticated.roles.includes(RoleName.SUPER_ADMIN)) {
    return authenticated;
  }
  if (!authenticated.permissions.includes(permission)) {
    throw new AppError(`Missing required permission: ${permission}`, 'FORBIDDEN');
  }
  return authenticated;
}

export function assertCanManageRole(actor: AuthUser, targetRole: RoleName): void {
  if (targetRole === RoleName.SUPER_ADMIN && !actor.roles.includes(RoleName.SUPER_ADMIN)) {
    throw new AppError(
      'Only a Super Admin can assign or modify Super Admin privileges',
      'FORBIDDEN',
    );
  }
  if (!actor.roles.includes(RoleName.SUPER_ADMIN) && !actor.permissions.includes(PermissionKey.ROLE_MANAGE)) {
    throw new AppError('Missing permission to manage roles', 'FORBIDDEN');
  }
}
