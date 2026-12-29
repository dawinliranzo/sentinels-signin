// What the signed-in user may open, the way the server decides it. The server
// checks every request itself; this only keeps the screen from offering things
// that would be refused.
const RECEPTIONIST = ['visits', 'prereg'];
export const can = (user, permission) => {
  if (!user) return false;
  if (user.switched || user.role === 'admin' || user.role === 'super_admin') return true;
  return (Array.isArray(user.permissions) ? user.permissions : RECEPTIONIST).includes(permission);
};
// Team management: nobody can give more than they have themselves
export const canGive = (user, permissions) => {
  if (!user) return false;
  if (user.switched || !Array.isArray(user.permissions)) return user.switched || user.role !== 'receptionist';
  return permissions.every((p) => user.permissions.includes(p));
};
