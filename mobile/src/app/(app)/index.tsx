import { Redirect } from "expo-router"

// As on the web, "/" is the dashboard
export default function Index() {
  return <Redirect href="/dashboard" />
}
