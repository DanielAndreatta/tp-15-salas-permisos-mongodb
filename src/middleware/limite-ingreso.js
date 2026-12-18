const { rateLimit } = require("express-rate-limit");

function crearLimiteIngreso() {
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: 10,
    standardHeaders: true,
    legacyHeaders: false,
    handler(req, res) {
      const mensaje =
        "Demasiados intentos de inicio de sesión. Esperá unos minutos e intentá de nuevo.";
      if (req.path.startsWith("/api/") || req.originalUrl.startsWith("/api/")) {
        return res.status(429).json({ error: mensaje });
      }
      return res.status(429).render("auth/login", {
        titulo: "Iniciar sesión",
        error: mensaje,
        valores: { email: req.body?.email ?? "" },
      });
    },
  });
}

module.exports = { crearLimiteIngreso };
