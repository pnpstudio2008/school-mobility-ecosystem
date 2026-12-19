export type Role = 'PARENT' | 'DRIVER' | 'SCHOOL_ADMIN' | 'VENDOR' | 'SUPER_ADMIN';

export interface AuthenticatedUser {
  userId: string;
  email: string;
  phone: string;
  fullName: string;
  role: Role;
  schoolId: string | null;
  vendorId: string | null;
  driverId?: string | null;
  guardianId?: string | null;
}
