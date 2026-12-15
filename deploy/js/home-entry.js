// Preserve tool links with hash routes and integration query strings.
if ((location.pathname === "/" || location.pathname === "/index.html") && !location.hash && !location.search) {
  location.replace("/orbiter.html");
}
