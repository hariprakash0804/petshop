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
  isBootstrapping: boolean;
  setSession: (accessToken: string, user: AuthUserState) => void;
  clearSession: () => void;
  setBootstrapped: () => void;
  isAdmin: () => boolean;
}

export const useAuthStore = create<AuthStore>((set, get) => ({
  accessToken: null,
  user: null,
  isBootstrapping: true,
  setSession: (accessToken, user) => set({ accessToken, user, isBootstrapping: false }),
  clearSession: () => set({ accessToken: null, user: null, isBootstrapping: false }),
  setBootstrapped: () => set({ isBootstrapping: false }),
  isAdmin: () => {
    const roles = get().user?.roles ?? [];
    return roles.includes(RoleName.ADMIN) || roles.includes(RoleName.SUPER_ADMIN);
  },
}));
