import { usuarioAEmail } from './usuario';

describe('usuarioAEmail', () => {
  it('convierte el usuario en correo interno', () => {
    expect(usuarioAEmail('  Rosa.M ')).toBe('rosa.m@usuarios.virgendechapi.invalid');
  });
  it('deja pasar un correo real', () => {
    expect(usuarioAEmail('Ana@Gmail.com')).toBe('ana@gmail.com');
  });
  it('rechaza usuarios inválidos', () => {
    expect(usuarioAEmail('ro')).toBeNull();
    expect(usuarioAEmail('rosa maria')).toBeNull();
    expect(usuarioAEmail('rosa-m')).toBeNull();
  });
});
