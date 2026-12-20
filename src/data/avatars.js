// Only a built-in portrait key or the RGB pixels of one square thumbnail.
// No file paths, SVGs, image metadata or third-party URLs in profiles.
import { roles } from './roles.js';
export const avatarSide = 96;
export const avatarLength = avatarSide * avatarSide * 4;
export const defaultAvatar = roles[0].id;
export function validAvatar(value) {
  return (
    typeof value === 'string' &&
    (roles.some((r) => r.id === value) ||
      (value.length === avatarLength && /^[A-Za-z0-9+/]+$/.test(value)))
  );
}
