const express = require("express");
const auth = require("../controladores/auth");
const { crearLimiteIngreso } = require("../middleware/limite-ingreso");

function crearRouterAuth() {
  const router = express.Router();
  const limitarIngreso = crearLimiteIngreso();

  router.get("/registro", auth.mostrarRegistro);
  router.get("/login", auth.mostrarLogin);
  router.post("/registro", auth.registrar);
  router.post("/login", limitarIngreso, auth.ingresar);
  // Cierre de sesión por POST en la web
  router.post("/salir", auth.salir);
  router.use(auth.manejarErrorAuth);
  return router;
}

function crearRouterAuthApi() {
  const router = express.Router();
  const limitarIngreso = crearLimiteIngreso();

  router.get("/sesion", auth.verSesion);
  router.get("/csrf", (req, res) => {
    res.json({ csrfToken: req.session.csrfToken ?? "" });
  });
  router.post("/registro", auth.registrar);
  router.post("/login", limitarIngreso, auth.ingresar);
  // Cierre de sesión por POST en la API
  router.post("/salir", auth.salir);
  router.use(auth.manejarErrorAuth);
  return router;
}

module.exports = { crearRouterAuth, crearRouterAuthApi };
