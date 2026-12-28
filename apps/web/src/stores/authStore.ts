import { create } from 'zustand';
import { PermissionKey, RoleName } from '@petshop/shared';

export interface AuthUserState {
  id: string;
  email: string;
  firstName: string;
  lastName: string;
  roles: RoleName[];
  permissions: PermissionKey[];
}

interface AuthStore {
  accessToken: string | null;
  user: AuthUserState | null;
  setSession: (accessToken: string, user: AuthUserState) => void;
  clearSession: () => void;
  isAdmin: () => boolean;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  accessToken: null,
  user: null,
  setSession: (accessToken, user) => set({ accessToken, user }),
  clearSession: () => set({ accessToken: null, user: null }),
  isAdmin: () => {
    const roles = get().user?.roles ?? [];
    return roles.includes(RoleName.ADMIN) || roles.includes(RoleName.SUPER_ADMIN);
  },
}));
