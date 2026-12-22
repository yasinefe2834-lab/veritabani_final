import jwt from 'jsonwebtoken';

const JWT_SECRET = process.env.JWT_SECRET || 'stokzeka_gelistirme_anahtari_2026';

/**
 * Kullanici icin 12 saat gecerli JWT oturum belirteci uretir.
 */
export function signToken(user) {
  return jwt.sign(
    {
      kullaniciId: user.KullaniciId,
      adSoyad: user.AdSoyad,
      eposta: user.Eposta,
      rol: user.Rol
    },
    JWT_SECRET,
    { expiresIn: '12h' }
  );
}

/**
 * Gelen istekteki Bearer JWT belirtecini dogrular.
 */
export function requireAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;

  if (!token) {
    return res.status(401).json({
      error: 'Oturum doğrulanamadı. Lütfen giriş yapın.'
    });
  }

  try {
    req.user = jwt.verify(token, JWT_SECRET);
    return next();
  } catch {
    return res.status(401).json({
      error: 'Oturum süresi dolmuş veya geçersiz. Lütfen yeniden giriş yapın.'
    });
  }
}

/**
 * Yalnizca Admin rolundeki kullanicilarin CRUD ve senkronizasyon islemlerine izin verir.
 */
export function requireAdmin(req, res, next) {
  if (!req.user || req.user.rol !== 'Admin') {
    return res.status(403).json({
      error: 'Yetkisiz işlem: Veri ekleme, güncelleme, silme ve senkronizasyon yalnızca Admin rolüne açıktır.'
    });
  }
  return next();
}
