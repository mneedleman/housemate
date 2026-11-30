// Landing page only: people who are already signed in go straight to the app.
// Loaded in <head> before anything renders, so they don't see the landing page flash.
if (localStorage.getItem("housemate-bearer")) location.replace("/dashboard")
