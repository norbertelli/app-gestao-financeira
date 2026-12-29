import React, { createContext, useContext, useEffect, useState, ReactNode } from 'react';
import { User } from 'firebase/auth';
import {
  loginWithGoogle,
  loginWithEmail,
  registerWithEmail,
  loginAsAdmin,
  logoutUser,
  onAuthChange,
  saveUserProfile,
  testConnection,
  safeStorage,
  sendResetPasswordEmail,
  changeUserPassword,
} from '../services/firebase';
import { recordAuditEvent } from '../services/auditLogger';

export type UserRole = 'super_admin' | 'admin' | 'user';

const SUPER_ADMIN_EMAIL = 'norberto.bertelli.nb@gmail.com';

interface AuthContextType {
  user: User | null;
  loading: boolean;
  isCloudSynced: boolean;
  isAdmin: boolean;
  isSuperAdmin: boolean;
  userRole: UserRole;
  lastSyncAt: Date | null;
  deviceId: string;
  login: () => Promise<void>;
  loginWithGoogle: () => Promise<void>;
  loginWithEmail: (email: string, pass: string) => Promise<void>;
  registerWithEmail: (email: string, pass: string, displayName?: string, phone?: string) => Promise<void>;
  loginAsAdmin: (username?: string, password?: string) => Promise<void>;
  loginAsSuperAdmin: () => Promise<void>;
  switchRoleForTesting: (role: UserRole) => Promise<void>;
  logout: () => Promise<void>;
  triggerSyncNotification: () => void;
  sendPasswordReset: (email: string) => Promise<void>;
  updateUserPassword: (newPassword: string) => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

export const AuthProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const [isAdmin, setIsAdmin] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [userRole, setUserRole] = useState<UserRole>('user');
  const [realIsSuperAdmin, setRealIsSuperAdmin] = useState(false);
  const [lastSyncAt, setLastSyncAt] = useState<Date | null>(new Date());
  const [deviceId] = useState(() => {
    const existing = safeStorage.getItem('finflow_device_id');
    if (existing) return existing;
    const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
    const generated = `dev_${Math.random().toString(36).substring(2, 9)}_${ua.includes('Mobile') ? 'mobile' : 'desktop'}`;
    safeStorage.setItem('finflow_device_id', generated);
    return generated;
  });

  const evaluateRoles = (
    activeUser: User | null,
    serverRole?: string | null
  ): { isAdminRole: boolean; isSuperAdminRole: boolean; role: UserRole } => {
    if (!activeUser) {
      return { isAdminRole: false, isSuperAdminRole: false, role: 'user' };
    }

    const emailLower = (activeUser.email || '').trim().toLowerCase();
    const isSuper = emailLower === SUPER_ADMIN_EMAIL;
    const isAdminAcc =
      isSuper || serverRole === 'admin' || serverRole === 'super_admin';

    const resolvedRole: UserRole = isSuper
      ? 'super_admin'
      : isAdminAcc
      ? 'admin'
      : 'user';

    return {
      isSuperAdminRole: isSuper,
      isAdminRole: isAdminAcc,
      role: resolvedRole,
    };
  };

  const syncUserAndRoles = async (activeUser: User | null, phone?: string) => {
    setUser(activeUser);
    if (!activeUser) {
      setIsAdmin(false);
      setIsSuperAdmin(false);
      setRealIsSuperAdmin(false);
      setUserRole('user');
      return;
    }

    // Apply immediate email-based super admin status while syncing PostgreSQL profile
    const initialRoles = evaluateRoles(activeUser);
    setIsAdmin(initialRoles.isAdminRole);
    setIsSuperAdmin(initialRoles.isSuperAdminRole);
    setRealIsSuperAdmin(initialRoles.isSuperAdminRole);
    setUserRole(initialRoles.role);

    try {
      const serverProfile = await saveUserProfile(
        activeUser,
        initialRoles.role === 'user' ? 'user' : 'admin',
        phone
      );
      const verifiedRoles = evaluateRoles(activeUser, serverProfile?.role);
      setIsAdmin(verifiedRoles.isAdminRole);
      setIsSuperAdmin(verifiedRoles.isSuperAdminRole);
      setRealIsSuperAdmin(verifiedRoles.isSuperAdminRole);
      setUserRole(verifiedRoles.role);
    } catch (err) {
      console.warn('Error syncing user profile (non-blocking):', err);
    }
  };

  useEffect(() => {
    // Clean up any legacy synthetic local sessions from older versions
    safeStorage.removeItem('finflow_synthetic_user');
    safeStorage.removeItem('finflow_admin_mode');
    safeStorage.removeItem('finflow_superadmin_mode');

    testConnection();

    let resolved = false;
    const fallbackTimer = setTimeout(() => {
      if (!resolved) {
        resolved = true;
        setLoading(false);
      }
    }, 6000);

    const unsubscribe = onAuthChange((currentUser) => {
      resolved = true;
      clearTimeout(fallbackTimer);
      setLoading(false);
      setLastSyncAt(new Date());
      syncUserAndRoles(currentUser).catch((err) => {
        console.warn('Background user role sync warning:', err);
      });
    });

    return () => {
      clearTimeout(fallbackTimer);
      unsubscribe();
    };
  }, []);

  const handleLoginWithGoogle = async () => {
    try {
      const loggedUser = await loginWithGoogle();
      if (loggedUser) {
        await syncUserAndRoles(loggedUser);
      }
    } catch (err) {
      console.error('Failed to log in with Google:', err);
      throw err;
    }
  };

  const handleLoginWithEmail = async (email: string, pass: string) => {
    try {
      const loggedUser = await loginWithEmail(email, pass);
      if (loggedUser) {
        setLoading(false);
        await syncUserAndRoles(loggedUser);
      }
    } catch (err) {
      console.error('Failed to log in with Email:', err);
      throw err;
    }
  };

  const handleRegisterWithEmail = async (
    email: string,
    pass: string,
    displayName?: string,
    phone?: string
  ) => {
    try {
      const loggedUser = await registerWithEmail(email, pass, displayName, phone);
      if (loggedUser) {
        setLoading(false);
        await syncUserAndRoles(loggedUser, phone);
      }
    } catch (err) {
      console.error('Failed to register:', err);
      throw err;
    }
  };

  const handleLoginAsAdmin = async (emailParam?: string, passParam?: string) => {
    try {
      const adminUser = await loginAsAdmin(emailParam, passParam);
      if (adminUser) {
        await syncUserAndRoles(adminUser);
        await recordAuditEvent(
          'ADMIN_LOGIN_SUCCESS',
          'AUTH',
          'INFO',
          'Sessão administrativa autenticada via Firebase Auth.',
          adminUser
        );
      }
    } catch (err) {
      console.error('Failed to log in as admin:', err);
      throw err;
    }
  };

  const handleLoginAsSuperAdmin = async () => {
    try {
      // Authenticate via real Google Sign-In so Super Admin receives a verified JWT token for PostgreSQL
      const loggedUser = await loginWithGoogle();
      if (loggedUser) {
        await syncUserAndRoles(loggedUser);
        await recordAuditEvent(
          'SUPER_ADMIN_LOGIN_SUCCESS',
          'AUTH',
          'INFO',
          `Autenticação Google concluída para ${loggedUser.email || 'administrador'}.`,
          loggedUser
        );
      }
    } catch (err) {
      console.error('Failed to log in as Super Admin:', err);
      throw err;
    }
  };

  // UI role preview switcher restricted strictly to authenticated Super Admins without replacing the real user session
  const switchRoleForTesting = async (role: UserRole) => {
    if (!realIsSuperAdmin || !user) return;
    if (role === 'super_admin') {
      setIsSuperAdmin(true);
      setIsAdmin(true);
      setUserRole('super_admin');
    } else if (role === 'admin') {
      setIsSuperAdmin(false);
      setIsAdmin(true);
      setUserRole('admin');
    } else {
      setIsSuperAdmin(false);
      setIsAdmin(false);
      setUserRole('user');
    }
    setLastSyncAt(new Date());
  };

  const logout = async () => {
    setLoading(true);
    try {
      await recordAuditEvent(
        'USER_LOGOUT',
        'AUTH',
        'INFO',
        `Sessão encerrada com sucesso para ${user?.email || 'usuário atual'}.`,
        user
      );
      safeStorage.removeItem('finflow_admin_mode');
      safeStorage.removeItem('finflow_superadmin_mode');
      safeStorage.removeItem('finflow_synthetic_user');
      await logoutUser();
      setUser(null);
      setIsAdmin(false);
      setIsSuperAdmin(false);
      setRealIsSuperAdmin(false);
      setUserRole('user');
    } catch (err) {
      console.error('Failed to log out:', err);
      setUser(null);
      setIsAdmin(false);
      setIsSuperAdmin(false);
      setRealIsSuperAdmin(false);
      setUserRole('user');
    } finally {
      setLoading(false);
    }
  };

  const triggerSyncNotification = () => {
    setLastSyncAt(new Date());
  };

  const sendPasswordReset = async (emailToReset: string) => {
    await sendResetPasswordEmail(emailToReset);
    await recordAuditEvent(
      'PASSWORD_RESET_REQUESTED',
      'AUTH',
      'INFO',
      `Solicitação de recuperação de senha enviada para: ${emailToReset}`
    );
  };

  const updateUserPassword = async (newPassword: string) => {
    await changeUserPassword(newPassword);
    await recordAuditEvent(
      'PASSWORD_CHANGED',
      'AUTH',
      'INFO',
      'Senha de acesso atualizada pelo usuário no sistema.',
      user || undefined
    );
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        loading,
        isCloudSynced: true,
        isAdmin,
        isSuperAdmin,
        userRole,
        lastSyncAt,
        deviceId,
        login: handleLoginWithGoogle,
        loginWithGoogle: handleLoginWithGoogle,
        loginWithEmail: handleLoginWithEmail,
        registerWithEmail: handleRegisterWithEmail,
        loginAsAdmin: handleLoginAsAdmin,
        loginAsSuperAdmin: handleLoginAsSuperAdmin,
        switchRoleForTesting,
        logout,
        triggerSyncNotification,
        sendPasswordReset,
        updateUserPassword,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};
