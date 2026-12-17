// An id for one request that adds something, sent again with each retry of it, so a retry after an
// error that hid a success gets back what was added instead of adding it twice. It only needs to
// be unique among one person's requests, so Math.random will do (React Native has no randomUUID).
export const newRequestId = () =>
  Date.now().toString(36) + Math.random().toString(36).slice(2) + Math.random().toString(36).slice(2)
