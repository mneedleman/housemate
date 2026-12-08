// Push notifications, loaded into the generated service worker (vite.config.ts, workbox.importScripts).
// The server sends { title, body, url, tag } (Notification#push_payload).

self.addEventListener("push", (event) => {
  let data = {}
  try {
    data = event.data ? event.data.json() : {}
  } catch {
    data = { body: event.data?.text() }
  }

  event.waitUntil(
    self.registration.showNotification(data.title || "Housemate", {
      body: data.body || "",
      tag: data.tag,
      icon: "/pwa-192x192.png",
      badge: "/pwa-64x64.png",
      data: { url: data.url || "/dashboard" },
    })
  )
})

// Tapping it opens the page it's about, in an open window of the app if there is one
self.addEventListener("notificationclick", (event) => {
  event.notification.close()
  const url = new URL(event.notification.data?.url || "/dashboard", self.location.origin).href

  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin)
      if (open) return open.navigate(url).then((client) => (client || open).focus())
      return self.clients.openWindow(url)
    })
  )
})
