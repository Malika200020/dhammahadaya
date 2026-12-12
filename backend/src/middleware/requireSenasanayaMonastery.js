// Guards the routes a logged-in monastery account uses for its own data.
// Shares the same session cookie as the main site's admin login (one
// express-session middleware, one cookie), but under its own key
// (senasanayaMonasteryId) so it can never be confused with adminUserId —
// an admin session alone does not satisfy this, and vice versa.
function requireSenasanayaMonastery(req, res, next) {
  if (!req.session || !req.session.senasanayaMonasteryId) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  next();
}

module.exports = { requireSenasanayaMonastery };
