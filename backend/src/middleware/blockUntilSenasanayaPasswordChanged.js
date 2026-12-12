// Mirrors blockUntilPasswordChanged for the main site: a monastery or
// admin account that hasn't changed its first-login (or super-admin-reset)
// temporary password yet cannot call any data route, not just be steered
// away from it in the UI. One shared flag works for both account kinds
// here because a given request is already scoped to one or the other by
// requireSenasanayaMonastery/requireSenasanayaAdmin before this runs.
function blockUntilSenasanayaPasswordChanged(req, res, next) {
  if (req.session.senasanayaMustChangePassword) {
    return res.status(403).json({ error: 'Password change required', mustChangePassword: true });
  }
  next();
}

module.exports = { blockUntilSenasanayaPasswordChanged };
