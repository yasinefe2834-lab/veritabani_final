import express from 'express';
import bcrypt from 'bcryptjs';
import { executeQuery } from '../db.js';
import { requireAuth, signToken } from '../middleware/auth.js';

const router = express.Router();

/**
 * POST /api/auth/login
 * E-posta ve sifre ile kullanici girisi yapar, JWT dondurur.
 */
router.post('/login', async (req, res) => {
  try {
    const { eposta, sifre } = req.body || {};
    if (!eposta || !sifre) {
      return res.status(400).json({ error: 'E-posta ve şifre alanları zorunludur.' });
    }

    const result = await executeQuery(
      `SELECT KullaniciId, AdSoyad, Eposta, SifreHash, Rol, Aktif
       FROM dbo.Kullanicilar
       WHERE Eposta = @Eposta;`,
      [{ name: 'Eposta', type: 'string', value: String(eposta).trim().toLowerCase() }]
    );

    if (result.recordset.length === 0) {
      return res.status(401).json({ error: 'E-posta veya şifre hatalı.' });
    }

    const user = result.recordset[0];
    if (!user.Aktif) {
      return res.status(403).json({ error: 'Bu kullanıcı hesabı pasif durumdadır.' });
    }

    const valid = await bcrypt.compare(String(sifre), user.SifreHash);
    if (!valid) {
      return res.status(401).json({ error: 'E-posta veya şifre hatalı.' });
    }

    const token = signToken(user);
    return res.json({
      token,
      user: {
        kullaniciId: user.KullaniciId,
        adSoyad: user.AdSoyad,
        eposta: user.Eposta,
        rol: user.Rol
      }
    });
  } catch (err) {
    return res.status(500).json({ error: `Giriş sırasında hata: ${err.message}` });
  }
});

/**
 * GET /api/auth/me
 * Aktif kullanici oturum bilgilerini dondurur.
 */
router.get('/me', requireAuth, (req, res) => {
  res.json({ user: req.user });
});

export default router;
